import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { TOTP, Secret } from "otpauth";
import { db } from "./db";
import { AppError, digest, hashPassword } from "./auth";
import type { User } from "@prisma/client";
export const emailConfigured = () =>
  process.env.RETOMIO_EMAIL_ENABLED === "true" &&
  !!process.env.RESEND_API_KEY &&
  !!process.env.RETOMIO_EMAIL_FROM &&
  !!process.env.APP_URL?.startsWith("https://");
export const twoFactorConfigured = () =>
  /^[a-fA-F0-9]{64}$/.test(process.env.RETOMIO_TOTP_KEY ?? "");
function key() {
  if (!twoFactorConfigured())
    throw new AppError("Autenticador não configurado. Contate o suporte.", 503);
  return Buffer.from(process.env.RETOMIO_TOTP_KEY!, "hex");
}
export function encryptSecret(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), ciphertext]
    .map((x) => x.toString("hex"))
    .join(".");
}
export function decryptSecret(value: string) {
  const [iv, tag, ct] = value.split(".").map((x) => Buffer.from(x, "hex"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString(
    "utf8",
  );
}
export function totpFor(secret: string, email: string) {
  return new TOTP({
    issuer: "Retomio",
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secret),
  });
}
export function newTotp(email: string) {
  const secret = new Secret({ size: 20 }).base32;
  return { secret, uri: totpFor(secret, email).toString() };
}
export function stepFor(
  secret: string,
  email: string,
  code: string,
  now = Date.now(),
) {
  if (!/^\d{6}$/.test(code)) return null;
  const delta = totpFor(secret, email).validate({
    token: code,
    timestamp: now,
    window: 1,
  });
  return delta === null ? null : Math.floor(now / 30000) + delta;
}
// Accept exactly once, including backup codes. Atomic comparison prevents concurrent replay.
export async function consumeSecondFactor(u: User, code: string) {
  if (!u.twoFactorSecret) return true;
  if (/^[a-f0-9]{16}$/i.test(code)) {
    const hash = digest(code.toLowerCase());
    if (!u.recoveryHashes.includes(hash)) return false;
    return (
      (
        await db.user.updateMany({
          where: {
            id: u.id,
            twoFactorSecret: u.twoFactorSecret,
            recoveryHashes: { equals: u.recoveryHashes },
          },
          data: { recoveryHashes: u.recoveryHashes.filter((x) => x !== hash) },
        })
      ).count === 1
    );
  }
  const step = stepFor(decryptSecret(u.twoFactorSecret), u.email, code);
  if (
    step === null ||
    (u.twoFactorLastStep !== null && step <= u.twoFactorLastStep)
  )
    return false;
  return (
    (
      await db.user.updateMany({
        where: {
          id: u.id,
          twoFactorSecret: u.twoFactorSecret,
          OR: [
            { twoFactorLastStep: null },
            { twoFactorLastStep: { lt: step } },
          ],
        },
        data: { twoFactorLastStep: step },
      })
    ).count === 1
  );
}
export async function issueAuthToken(userId: string, kind: "RESET" | "VERIFY") {
  const token = randomBytes(32).toString("hex"),
    hash = digest(token);
  await db.authToken.create({
    data: {
      hash,
      userId,
      kind,
      expiresAt: new Date(
        Date.now() + (kind === "RESET" ? 30 : 60 * 24) * 60000,
      ),
    },
  });
  return token;
}
export async function consumeAuthToken(
  token: string,
  kind: "RESET" | "VERIFY",
  newPassword?: string,
) {
  const hash = digest(token);
  const passwordHash =
    kind === "RESET" && newPassword ? await hashPassword(newPassword) : null;
  return db.$transaction(async (tx) => {
    const row = await tx.authToken.findUnique({
      where: { hash },
      include: { user: true },
    });
    if (
      !row ||
      row.kind !== kind ||
      row.expiresAt <= new Date() ||
      !row.user.active ||
      (kind === "RESET" && !passwordHash)
    )
      throw new AppError("Link inválido ou vencido.", 400);
    const consumed = await tx.authToken.deleteMany({
      where: { hash, kind, expiresAt: { gt: new Date() } },
    });
    if (consumed.count !== 1)
      throw new AppError("Link inválido ou vencido.", 400);
    // Password reset does not disable the enrolled authenticator.
    await tx.user.update({
      where: { id: row.userId },
      data:
        kind === "RESET"
          ? { passwordHash: passwordHash! }
          : { emailVerifiedAt: new Date() },
    });
    await tx.authToken.deleteMany({ where: { userId: row.userId, kind } });
    if (kind === "RESET")
      await tx.session.deleteMany({ where: { userId: row.userId } });
    await tx.audit.create({
      data: {
        tenantId: row.user.tenantId,
        actorId: row.userId,
        action: kind === "RESET" ? "auth.reset" : "auth.emailVerified",
        target: row.userId,
      },
    });
  });
}
export async function sendAccountLink(
  u: { id: string; email: string },
  kind: "RESET" | "VERIFY",
  send = fetch,
) {
  if (!emailConfigured())
    throw new AppError("E-mail transacional ainda não configurado.", 503);
  const token = await issueAuthToken(u.id, kind);
  const url = new URL("/conta", process.env.APP_URL);
  url.hash = kind.toLowerCase() + "=" + token;
  try {
    const result = await send("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": "retomio/" + digest(token),
      },
      body: JSON.stringify({
        from: process.env.RETOMIO_EMAIL_FROM,
        to: [u.email],
        subject:
          kind === "RESET"
            ? "Redefinir sua senha — Retomio"
            : "Confirme seu e-mail — Retomio",
        text:
          "Abra este link pessoal para concluir: " +
          url +
          "\nSe não solicitou, ignore. Nunca compartilhe o link.",
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!result.ok) throw new Error("Transactional provider error");
  } catch {
    await db.authToken.deleteMany({ where: { hash: digest(token) } });
    throw new AppError(
      "Não foi possível enviar o e-mail. Tente mais tarde.",
      503,
    );
  }
}
