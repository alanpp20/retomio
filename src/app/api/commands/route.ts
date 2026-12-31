import { z } from "zod";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import {
  currentActor,
  bootstrapAdmin,
  createSession,
  endSession,
  hashPassword,
  verifyPassword,
  digest,
  rateLimit,
  AppError,
  onlyOwner,
} from "@/lib/auth";
import { command } from "@/lib/commands";
import { cookies } from "next/headers";
import {
  emailConfigured,
  twoFactorConfigured,
  consumeSecondFactor,
  consumeAuthToken,
  sendAccountLink,
  newTotp,
  encryptSecret,
  decryptSecret,
  stepFor,
} from "@/lib/account-security";
import { label, email, password, sector, phone } from "@/lib/validation";
import { createDemo } from "@/lib/demo";
import { workspace, adminWorkspace } from "@/lib/workspace";
import { commercialAI } from "@/lib/integrations";
import { weeklySummary } from "@/lib/intelligence";
import { featureAllowed } from "@/lib/plans";
import { checkout, portal, invoices } from "@/lib/stripe";
export const runtime = "nodejs";
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const genericHash = "87d823ce0087ad33d228c860b70f7a4d:".concat("0".repeat(128));
export async function POST(req: Request) {
  try {
    const origin = req.headers.get("origin");
    const expected = process.env.APP_URL
      ? new URL(process.env.APP_URL).origin
      : new URL(req.url).origin;
    if (origin !== expected) throw new AppError("Origem não autorizada.", 403);
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      throw new AppError("Conteúdo inválido.", 415);
    if (Number(req.headers.get("content-length") ?? 0) > 350000)
      throw new AppError("Conteúdo excessivo.", 413);
    const reader = req.body?.getReader();
    if (!reader) throw new AppError("Conteúdo inválido.");
    let bytes = 0;
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 350000) {
        await reader.cancel();
        throw new AppError("Conteúdo excessivo.", 413);
      }
      chunks.push(value);
    }
    let body: unknown;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      throw new AppError("JSON inválido.");
    }
    const { action, data } = z
      .object({ action: z.string().max(60), data: z.unknown().optional() })
      .parse(body);
    const ip =
      process.env.TRUST_PROXY === "true"
        ? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
        : "local";
    if (action === "auth.login") {
      const v = z
        .object({
          email,
          password: z.string().min(1).max(128),
          otp: z.string().trim().max(16).optional(),
        })
        .parse(data);
      await rateLimit("login:ip:" + ip, 100, 900);
      await rateLimit("login:email:" + v.email, 8, 900);
      let u = await db.user.findUnique({
        where: { email: v.email },
        include: { tenant: { select: { active: true } } },
      });
      if (!u && (await bootstrapAdmin(v.email, v.password))) {
        u = await db.user.findUnique({
          where: { email: v.email },
          include: { tenant: { select: { active: true } } },
        });
      }
      const good = await verifyPassword(
        v.password,
        u?.passwordHash ?? genericHash,
      );
      if (!u || !good || !u.active || (u.role !== "ADMIN" && !u.tenant?.active))
        throw new AppError("E-mail ou senha inválidos.", 401);
      if (u.twoFactorSecret && !(await consumeSecondFactor(u, v.otp ?? "")))
        throw new AppError(
          "Informe um código válido do autenticador ou de recuperação.",
          401,
        );
      await createSession(u.id);
      await db.audit.create({
        data: {
          tenantId: u.tenantId,
          actorId: u.id,
          action: "auth.login",
          target: u.id,
        },
      });
      return json({ ok: true });
    }
    if (action === "auth.recover") {
      const { email: address } = z.object({ email }).parse(data);
      await rateLimit("recover:ip:" + ip, 20, 3600);
      await rateLimit("recover:email:" + address, 3, 3600);
      if (!emailConfigured())
        throw new AppError(
          "Recuperação por e-mail ainda não configurada. Contate o suporte.",
          503,
        );
      const u = await db.user.findUnique({
        where: { email: address },
        include: { tenant: { select: { demo: true } } },
      });
      if (u?.active && !u.tenant?.demo) {
        try {
          await sendAccountLink(u, "RESET");
        } catch {
          console.error("Falha no envio transacional de recuperação.");
        }
      }
      return json({ ok: true });
    }
    if (action === "auth.reset" || action === "auth.verifyEmail") {
      await rateLimit("auth-link:" + ip, 30, 3600);
      const { token, newPassword } = z
        .object({
          token: z.string().regex(/^[a-f0-9]{64}$/),
          newPassword: password.optional(),
        })
        .parse(data);
      if (action === "auth.reset" && !newPassword)
        throw new AppError("Informe a nova senha.");
      await consumeAuthToken(
        token,
        action === "auth.reset" ? "RESET" : "VERIFY",
        newPassword,
      );
      return json({ ok: true });
    }
    if (action === "auth.signup") {
      await rateLimit("signup:" + ip, 15, 3600);
      const v = z
        .object({ company: label, sector, name: label, email, password })
        .parse(data);
      if (process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase() === v.email)
        throw new AppError("E-mail indisponível.", 409);
      const passwordHash = await hashPassword(v.password);
      const u = await db.$transaction(async (tx) => {
        const plan = await tx.plan.findFirst({
          where: { active: true, code: "essential" },
          orderBy: { createdAt: "asc" },
        });
        const t = await tx.tenant.create({
          data: {
            name: v.company,
            sector: v.sector,
            planId: plan?.id ?? null,
            trialEndsAt: new Date(Date.now() + 14 * 86400000),
          },
        });
        const u = await tx.user.create({
          data: {
            name: v.name,
            email: v.email,
            passwordHash,
            tenantId: t.id,
            role: "OWNER",
          },
        });
        await tx.template.create({
          data: {
            tenantId: t.id,
            title: "Retomar proposta",
            body: "Olá, {{contato}}! Tudo bem? Podemos conversar sobre a proposta {{proposta}} para {{cliente}}?",
          },
        });
        await tx.audit.create({
          data: {
            tenantId: t.id,
            actorId: u.id,
            action: "auth.signup",
            target: t.id,
          },
        });
        return u;
      });
      await createSession(u.id);
      return json({ ok: true }, 201);
    }
    if (action === "demo.start") {
      await rateLimit("demo:" + ip, 30, 3600);
      const uid = await createDemo();
      await createSession(uid, true);
      return json({ ok: true }, 201);
    }
    if (action === "demo.request") {
      await rateLimit("lead:" + ip, 15, 3600);
      const v = z
        .object({
          name: label,
          company: label,
          email,
          phone,
          sector,
          consent: z.literal(true),
        })
        .parse(data);
      await db.demoRequest.create({
        data: {
          name: v.name,
          company: v.company,
          email: v.email,
          phone: v.phone,
          sector: v.sector,
        },
      });
      return json({ ok: true }, 201);
    }
    if (action === "auth.logout") {
      const current = await currentActor();
      await endSession();
      if (current)
        await db.audit.create({
          data: {
            tenantId: current.tenantId,
            actorId: current.id,
            action: "auth.logout",
            target: current.id,
          },
        });
      return json({ ok: true });
    }
    const a = await currentActor();
    if (!a) throw new AppError("Sessão expirada. Entre novamente.", 401);
    await rateLimit("user:" + a.id, 240, 60);
    if (action === "workspace")
      return json({
        ok: true,
        data: a.role === "ADMIN" ? await adminWorkspace(a) : await workspace(a),
      });
    if (action === "intelligence.aiSummary") {
      const tid = onlyOwner(a);
      if (a.demo)
        throw new AppError("IA externa indisponível na demonstração.", 403);
      const { consent } = z.object({ consent: z.literal(true) }).parse(data);
      if (!consent)
        throw new AppError("Confirme o envio de indicadores agregados.", 400);
      await rateLimit("external-ai:" + tid, 5, 3600);
      const w = await workspace(a);
      if (
        !w.aiEnabled ||
        !featureAllowed(
          w.tenant.plan?.code,
          "intelligence",
          w.tenant.billing === "TRIAL" &&
            !!w.tenant.trialEndsAt &&
            w.tenant.trialEndsAt > new Date(),
          w.tenant.billing === "ACTIVE",
        )
      )
        throw new AppError("IA externa indisponível para esta empresa.", 403);
      const text = await commercialAI(weeklySummary(w.proposals, w.contracts));
      await db.audit.create({
        data: { tenantId: tid, actorId: a.id, action, target: tid },
      });
      return json({ ok: true, data: { text } });
    }
    if (action === "tenant.export") {
      const tid = onlyOwner(a);
      const w = await workspace(a);
      const [runs, revisions, attachments] = await Promise.all([
        db.automationRun.findMany({ where: { tenantId: tid } }),
        db.proposalRevision.findMany({ where: { tenantId: tid } }),
        db.attachment.findMany({ where: { tenantId: tid } }),
      ]);
      const audit = await db.audit.findMany({
        where: { tenantId: tid },
        orderBy: { createdAt: "asc" },
      });
      await db.audit.create({
        data: {
          tenantId: tid,
          actorId: a.id,
          action: "tenant.export",
          target: tid,
        },
      });
      return json({
        ok: true,
        data: {
          ...w,
          audit,
          runs,
          revisions,
          attachments: attachments.map(({ bytes, ...item }) => ({
            ...item,
            base64: Buffer.from(bytes).toString("base64"),
          })),
        },
      });
    }
    if (action === "billing.checkout") {
      const { interval } = z
        .object({ interval: z.enum(["month", "year"]).default("month") })
        .parse(data ?? {});
      return json({ ok: true, data: await checkout(a, interval) });
    }
    if (action === "billing.invoices")
      return json({ ok: true, data: await invoices(a) });
    if (action === "billing.portal")
      return json({ ok: true, data: await portal(a) });
    if (action.startsWith("account.")) {
      if (a.demo) throw new AppError("Indisponível na demonstração.", 403);
      const u = await db.user.findUniqueOrThrow({ where: { id: a.id } });
      const currentHash = digest(
        (await cookies()).get("cz_session")?.value ?? "",
      );
      if (action === "account.status")
        return json({
          ok: true,
          data: {
            verified: !!u.emailVerifiedAt,
            emailConfigured: emailConfigured(),
            twoFactor: !!u.twoFactorSecret,
            twoFactorConfigured: twoFactorConfigured(),
            sessions: await db.session.count({
              where: { userId: a.id, expiresAt: { gt: new Date() } },
            }),
          },
        });
      if (action === "account.verify") {
        await rateLimit("verify:" + a.id, 3, 3600);
        if (!u.emailVerifiedAt) await sendAccountLink(u, "VERIFY");
        return json({ ok: true });
      }
      if (action === "account.revokeOthers") {
        await db.$transaction([
          db.session.deleteMany({
            where: { userId: a.id, id: { not: currentHash } },
          }),
          db.audit.create({
            data: { tenantId: a.tenantId, actorId: a.id, action, target: a.id },
          }),
        ]);
        return json({ ok: true });
      }
      await rateLimit("security:" + a.id, 8, 900);
      const v = z
        .object({
          current: z.string().min(1).max(128),
          otp: z.string().trim().max(16).optional(),
        })
        .parse(data);
      if (!(await verifyPassword(v.current, u.passwordHash)))
        throw new AppError("Senha atual inválida.", 403);
      if (action === "account.totpStart") {
        if (u.twoFactorSecret)
          throw new AppError("Autenticador já ativado.", 409);
        const setup = newTotp(u.email);
        await db.user.updateMany({
          where: { id: a.id, twoFactorSecret: null },
          data: { twoFactorPending: encryptSecret(setup.secret) },
        });
        return json({ ok: true, data: setup });
      }
      if (action === "account.totpEnable") {
        if (u.twoFactorSecret || !u.twoFactorPending)
          throw new AppError("Inicie uma nova configuração.", 409);
        const step = stepFor(
          decryptSecret(u.twoFactorPending),
          u.email,
          v.otp ?? "",
        );
        if (step === null) throw new AppError("Código inválido.", 400);
        const codes = Array.from({ length: 10 }, () =>
          randomBytes(8).toString("hex"),
        );
        await db.$transaction(async (tx) => {
          const changed = await tx.user.updateMany({
            where: {
              id: a.id,
              twoFactorSecret: null,
              twoFactorPending: u.twoFactorPending,
            },
            data: {
              twoFactorSecret: u.twoFactorPending,
              twoFactorPending: null,
              twoFactorLastStep: step,
              recoveryHashes: codes.map(digest),
            },
          });
          if (changed.count !== 1)
            throw new AppError("Configuração alterada. Comece novamente.", 409);
          await tx.session.deleteMany({
            where: { userId: a.id, id: { not: currentHash } },
          });
          await tx.audit.create({
            data: { tenantId: a.tenantId, actorId: a.id, action, target: a.id },
          });
        });
        return json({ ok: true, data: { codes } });
      }
      if (action === "account.totpDisable") {
        if (!u.twoFactorSecret || !(await consumeSecondFactor(u, v.otp ?? "")))
          throw new AppError(
            "Código do autenticador ou recuperação inválido.",
            403,
          );
        await db.$transaction([
          db.user.update({
            where: { id: a.id },
            data: {
              twoFactorSecret: null,
              twoFactorPending: null,
              twoFactorLastStep: null,
              recoveryHashes: [],
            },
          }),
          db.session.deleteMany({
            where: { userId: a.id, id: { not: currentHash } },
          }),
          db.audit.create({
            data: { tenantId: a.tenantId, actorId: a.id, action, target: a.id },
          }),
        ]);
        return json({ ok: true });
      }
      throw new AppError("Operação inexistente.", 404);
    }
    if (action === "team.password") {
      if (a.demo) throw new AppError("Indisponível na demonstração.", 403);
      const { current, newPassword } = z
        .object({ current: z.string().min(1).max(128), newPassword: password })
        .parse(data);
      const u = await db.user.findUniqueOrThrow({ where: { id: a.id } });
      if (!(await verifyPassword(current, u.passwordHash)))
        throw new AppError("Senha atual inválida.", 403);
      await db.$transaction([
        db.user.update({
          where: { id: a.id },
          data: { passwordHash: await hashPassword(newPassword) },
        }),
        db.session.deleteMany({ where: { userId: a.id } }),
        db.audit.create({
          data: { tenantId: a.tenantId, actorId: a.id, action, target: a.id },
        }),
      ]);
      await createSession(a.id);
      return json({ ok: true });
    }
    const result = await command(a, action, data);
    if (action === "tenant.delete") await endSession();
    return json({ ok: true, data: result });
  } catch (e) {
    if (e instanceof AppError)
      return json({ ok: false, error: e.message }, e.status);
    if (e instanceof z.ZodError)
      return json(
        {
          ok: false,
          error: e.issues
            .map((i) => i.message)
            .slice(0, 3)
            .join(" "),
        },
        400,
      );
    const code = (e as { code?: string })?.code;
    if (code === "P2002")
      return json(
        { ok: false, error: "Já existe um registro com este identificador." },
        409,
      );
    if (code === "P2025")
      return json({ ok: false, error: "Registro não encontrado." }, 404);
    if (code === "P2003")
      return json({ ok: false, error: "Registro relacionado inválido." }, 400);
    console.error(
      "Falha na operação",
      code ?? "INTERNAL",
      randomBytes(4).toString("hex"),
    );
    return json(
      { ok: false, error: "Não foi possível concluir a operação." },
      500,
    );
  }
}
