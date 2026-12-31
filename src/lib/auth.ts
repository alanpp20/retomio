import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db } from "./db";
import { cookies } from "next/headers";
import type { Role } from "@prisma/client";
const scryptAsync = promisify(scrypt);
const cookieName = "cz_session";
export const digest = (t: string) =>
  createHash("sha256").update(t).digest("hex");
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return (
    salt +
    ":" +
    ((await scryptAsync(password, salt, 64)) as Buffer).toString("hex")
  );
}
export async function verifyPassword(password: string, encoded: string) {
  const [salt, hash] = encoded.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = (await scryptAsync(password, salt, 64)) as Buffer;
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
// Optional first-admin bootstrap, only for a configured email/password hash.
// Disabled unless both secrets are present; never overrides an existing account.
export async function bootstrapAdmin(email: string, password: string) {
  if (
    !process.env.ADMIN_BOOTSTRAP_EMAIL ||
    !process.env.ADMIN_BOOTSTRAP_PASSWORD_HASH ||
    email !== process.env.ADMIN_BOOTSTRAP_EMAIL.trim().toLowerCase() ||
    !/^[0-9a-f]{32}:[0-9a-f]{128}$/.test(
      process.env.ADMIN_BOOTSTRAP_PASSWORD_HASH,
    ) ||
    !(await verifyPassword(password, process.env.ADMIN_BOOTSTRAP_PASSWORD_HASH))
  )
    return false;
  return db.$transaction(async (tx) => {
    // PostgreSQL transaction-level advisory lock serializes initial provisioning.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(2192831)::text`;
    if (await tx.user.findFirst({ where: { role: "ADMIN" } })) return false;
    if (await tx.user.findUnique({ where: { email } })) return false;
    const u = await tx.user.create({
      data: {
        email,
        name: "Administrador Retomio",
        role: "ADMIN",
        passwordHash: process.env.ADMIN_BOOTSTRAP_PASSWORD_HASH!,
      },
    });
    await tx.audit.create({
      data: { actorId: u.id, action: "admin.bootstrap", target: u.id },
    });
    return true;
  });
}
export type Actor = {
  id: string;
  name: string;
  email: string;
  role: Role;
  tenantId: string | null;
  demo: boolean;
};
export async function actorFromToken(
  token: string | undefined,
): Promise<Actor | null> {
  if (!token || token.length !== 64) return null;
  const session = await db.session.findUnique({
    where: { id: digest(token) },
    include: { user: { include: { tenant: true } } },
  });
  if (!session || session.expiresAt <= new Date() || !session.user.active)
    return null;
  const u = session.user;
  if (u.role !== "ADMIN" && (!u.tenant?.active || !u.tenantId)) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    tenantId: u.tenantId,
    demo: u.tenant?.demo ?? false,
  };
}
export async function currentActor() {
  return actorFromToken((await cookies()).get(cookieName)?.value);
}
export async function createSession(userId: string, demo = false) {
  const store = await cookies();
  const previous = store.get(cookieName)?.value;
  if (previous)
    await db.session.deleteMany({ where: { id: digest(previous) } });
  const token = randomBytes(32).toString("hex");
  const age = demo ? 7200 : 60 * 60 * 24 * 7;
  await db.session.create({
    data: {
      id: digest(token),
      userId,
      expiresAt: new Date(Date.now() + age * 1000),
    },
  });
  const secure = (process.env.APP_URL ?? "").startsWith("https://");
  store.set(cookieName, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: age,
  });
}
export async function endSession() {
  const store = await cookies();
  const t = store.get(cookieName)?.value;
  if (t) await db.session.deleteMany({ where: { id: digest(t) } });
  store.delete(cookieName);
}
export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function tenantOf(a: Actor) {
  if (!a.tenantId || a.role === "ADMIN")
    throw new AppError("Acesso restrito à empresa.", 403);
  return a.tenantId;
}
export function onlyOwner(a: Actor) {
  if (a.role !== "OWNER")
    throw new AppError("Apenas o gestor pode executar esta ação.", 403);
  return tenantOf(a);
}
export function onlyAdmin(a: Actor) {
  if (a.role !== "ADMIN")
    throw new AppError("Acesso administrativo obrigatório.", 403);
}
export async function rateLimit(key: string, amount: number, seconds: number) {
  const id = digest(key);
  const now = new Date();
  const expires = new Date(now.getTime() + seconds * 1000);
  // Atomic upsert (only fixed-window counters; expiry cannot reset concurrently).
  const row = await db.$queryRaw<
    { count: number }[]
  >`INSERT INTO "RateLimit" ("key","count","expiresAt") VALUES (${id},1,${expires}) ON CONFLICT ("key") DO UPDATE SET "count"=CASE WHEN "RateLimit"."expiresAt"<=${now} THEN 1 ELSE "RateLimit"."count"+1 END,"expiresAt"=CASE WHEN "RateLimit"."expiresAt"<=${now} THEN ${expires} ELSE "RateLimit"."expiresAt" END RETURNING "count"`;
  if (row[0].count > amount)
    throw new AppError("Muitas tentativas. Tente novamente mais tarde.", 429);
}
