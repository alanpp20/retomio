import { z } from "zod";
import Papa from "papaparse";
import { db } from "./db";
import {
  Actor,
  AppError,
  tenantOf,
  onlyOwner,
  onlyAdmin,
  hashPassword,
} from "./auth";
import {
  clientSchema,
  contactSchema,
  proposalSchema,
  contractSchema,
  templateSchema,
  id,
  label,
  email,
  password,
  cents,
  sector,
} from "./validation";
import { STAGES, isStale } from "./domain";
import { evaluateAutomations, TRIGGERS } from "./automations";
import { featureAllowed } from "./plans";
import { stripe, lockBilling } from "./stripe";
import type { Prisma } from "@prisma/client";
const audit = (
  tx: Prisma.TransactionClient,
  a: Actor,
  action: string,
  target: string,
) =>
  tx.audit.create({
    data: { tenantId: a.tenantId, actorId: a.id, action, target },
  });
const missing = () => new AppError("Registro não encontrado.", 404);
const ensure = (count: number) => {
  if (!count) throw missing();
};
async function clientExists(
  tx: Prisma.TransactionClient,
  tenantId: string,
  clientId: string,
) {
  if (
    !(await tx.client.findUnique({
      where: { tenantId_id: { tenantId, id: clientId } },
      select: { id: true },
    }))
  )
    throw missing();
}
async function memberExists(
  tx: Prisma.TransactionClient,
  tenantId: string,
  id: string | null | undefined,
) {
  if (
    id &&
    !(await tx.user.findFirst({
      where: { id, tenantId, active: true },
      select: { id: true },
    }))
  )
    throw missing();
}
async function revision(
  tx: Prisma.TransactionClient,
  a: Actor,
  tenantId: string,
  proposalId: string,
) {
  const p = await tx.proposal.findUniqueOrThrow({
    where: { tenantId_id: { tenantId, id: proposalId } },
  });
  await tx.proposalRevision.create({
    data: {
      tenantId,
      proposalId,
      actorId: a.id,
      snapshot: JSON.parse(JSON.stringify(p)),
    },
  });
}
async function automationAccess(
  tx: Prisma.TransactionClient,
  a: Actor,
  tenantId: string,
) {
  const t = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: {
      billing: true,
      trialEndsAt: true,
      plan: { select: { code: true } },
    },
  });
  if (
    !featureAllowed(
      t.plan?.code,
      "automation",
      a.demo ||
        (t.billing === "TRIAL" &&
          !!t.trialEndsAt &&
          t.trialEndsAt > new Date()),
      t.billing === "ACTIVE",
    )
  )
    throw new AppError(
      "Automações disponíveis no plano Business ou durante a avaliação.",
      403,
    );
}
export async function command(
  a: Actor,
  action: string,
  raw: unknown,
): Promise<unknown> {
  if (action.startsWith("admin.")) {
    onlyAdmin(a);
    return db.$transaction(async (tx) => {
      switch (action) {
        case "admin.plan": {
          const { id: pid, ...data } = z
            .object({
              id: id.optional(),
              name: label,
              setupCents: cents,
              monthlyCents: cents,
              annualCents: z
                .union([cents, z.literal("")])
                .optional()
                .transform((v) => (v === "" ? null : v)),
              stripePriceId: z
                .string()
                .max(100)
                .regex(/^price_[A-Za-z0-9]+$|^$/)
                .default(""),
              stripeAnnualPriceId: z
                .string()
                .max(100)
                .regex(/^price_[A-Za-z0-9]+$|^$/)
                .optional(),
              stripeSetupId: z
                .string()
                .max(100)
                .regex(/^price_[A-Za-z0-9]+$|^$/)
                .default(""),
              active: z.boolean(),
            })
            .parse(raw);
          const result = pid
            ? await tx.plan.update({ where: { id: pid }, data })
            : await tx.plan.create({ data });
          await audit(tx, a, action, result.id);
          return result;
        }
        case "admin.tenant": {
          const {
            id: tid,
            planId,
            billing,
            active,
          } = z
            .object({
              id,
              planId: z.union([id, z.literal("")]),
              billing: z.enum([
                "TRIAL",
                "PENDING",
                "ACTIVE",
                "OVERDUE",
                "CANCELLED",
              ]),
              active: z.boolean(),
            })
            .parse(raw);
          await lockBilling(tx, tid);
          const existing = await tx.tenant.findFirst({
            where: { id: tid, demo: false },
          });
          if (!existing) throw missing();
          if (
            existing.stripeSubscription &&
            (existing.planId !== (planId || null) ||
              existing.billing !== billing)
          )
            throw new AppError(
              "Empresa com assinatura Stripe: gerencie a cobrança no provedor; o acesso pode ser suspenso aqui.",
              409,
            );
          ensure(
            (
              await tx.tenant.updateMany({
                where: { id: tid, demo: false },
                data: { planId: planId || null, billing, active },
              })
            ).count,
          );
          await audit(tx, a, action, tid);
          return {};
        }
        case "admin.lead": {
          const { id: lid, status } = z
            .object({
              id,
              status: z.enum(["NOVO", "CONTATADO", "QUALIFICADO", "ARQUIVADO"]),
            })
            .parse(raw);
          ensure(
            (
              await tx.demoRequest.updateMany({
                where: { id: lid },
                data: { status },
              })
            ).count,
          );
          await audit(tx, a, action, lid);
          return {};
        }
        case "admin.lead.delete": {
          const { id: lid } = z.object({ id }).parse(raw);
          ensure(
            (await tx.demoRequest.deleteMany({ where: { id: lid } })).count,
          );
          await audit(tx, a, action, lid);
          return {};
        }
        default:
          throw new AppError("Ação desconhecida.", 404);
      }
    });
  }
  const tenantId = tenantOf(a);
  return db.$transaction(
    async (tx) => {
      switch (action) {
        case "client.save": {
          const { id: rid, ...data } = clientSchema.parse(raw);
          const duplicate = await tx.client.findFirst({
            where: {
              tenantId,
              name: { equals: data.name, mode: "insensitive" },
              ...(rid ? { id: { not: rid } } : {}),
            },
            select: { id: true },
          });
          if (duplicate)
            throw new AppError(
              "Já existe um cliente com este nome. Edite o cadastro existente.",
              409,
            );
          const r = rid
            ? (ensure(
                (
                  await tx.client.updateMany({
                    where: { id: rid, tenantId },
                    data,
                  })
                ).count,
              ),
              { id: rid })
            : await tx.client.create({ data: { tenantId, ...data } });
          await audit(tx, a, action, r.id);
          return r;
        }
        case "contact.save": {
          const { id: rid, consent, ...fields } = contactSchema.parse(raw);
          const data = {
            ...fields,
            ...(consent === undefined
              ? {}
              : { consentAt: consent ? new Date() : null }),
          };
          await clientExists(tx, tenantId, data.clientId);
          const r = rid
            ? (ensure(
                (
                  await tx.contact.updateMany({
                    where: { id: rid, tenantId },
                    data,
                  })
                ).count,
              ),
              { id: rid })
            : await tx.contact.create({ data: { tenantId, ...data } });
          await audit(tx, a, action, r.id);
          return r;
        }
        case "proposal.save": {
          const {
            id: rid,
            nextContactAt,
            assignedToId,
            ...fields
          } = proposalSchema.parse(raw);
          await clientExists(tx, tenantId, fields.clientId);
          await memberExists(tx, tenantId, assignedToId);
          const existing = rid
            ? await tx.proposal.findUnique({
                where: { tenantId_id: { tenantId, id: rid } },
              })
            : null;
          if (rid && !existing) throw missing();
          const closed = fields.stage === "WON" || fields.stage === "LOST";
          const recovery =
            existing?.recoveryStartedAt ??
            (existing && isStale(existing) ? new Date() : null);
          const data = {
            ...fields,
            ...(assignedToId !== undefined
              ? { assignedToId: assignedToId || null }
              : {}),
            recoveryStartedAt: recovery,
            recoveredAt:
              fields.stage === "WON" && recovery
                ? (existing?.recoveredAt ?? new Date())
                : null,
            nextContactAt: nextContactAt || null,
            closedAt:
              closed && existing?.stage === fields.stage
                ? existing.closedAt
                : closed
                  ? new Date()
                  : null,
          };
          const r = rid
            ? (ensure(
                (
                  await tx.proposal.updateMany({
                    where: { id: rid, tenantId },
                    data,
                  })
                ).count,
              ),
              { id: rid })
            : await tx.proposal.create({ data: { tenantId, ...data } });
          await revision(tx, a, tenantId, r.id);
          await audit(tx, a, action, r.id);
          return r;
        }
        case "proposal.stage": {
          const { id: rid, stage } = z
            .object({ id, stage: z.enum(STAGES) })
            .parse(raw);
          const old = await tx.proposal.findUnique({
            where: { tenantId_id: { tenantId, id: rid } },
          });
          if (!old) throw missing();
          const recovery =
            old.recoveryStartedAt ?? (isStale(old) ? new Date() : null);
          ensure(
            (
              await tx.proposal.updateMany({
                where: { id: rid, tenantId },
                data: {
                  stage,
                  recoveryStartedAt: recovery,
                  recoveredAt:
                    stage === "WON" && recovery
                      ? (old.recoveredAt ?? new Date())
                      : null,
                  closedAt:
                    stage === "WON" || stage === "LOST"
                      ? old.stage === stage
                        ? old.closedAt
                        : new Date()
                      : null,
                },
              })
            ).count,
          );
          await revision(tx, a, tenantId, rid);
          await audit(tx, a, action, rid);
          return {};
        }
        case "proposal.followup": {
          const { id: rid } = z.object({ id }).parse(raw);
          const old = await tx.proposal.findUnique({
            where: { tenantId_id: { tenantId, id: rid } },
          });
          if (!old) throw missing();
          ensure(
            (
              await tx.proposal.updateMany({
                where: { id: rid, tenantId },
                data: {
                  lastContactAt: new Date(),
                  nextContactAt: null,
                  recoveryStartedAt:
                    old.recoveryStartedAt ?? (isStale(old) ? new Date() : null),
                },
              })
            ).count,
          );
          await audit(tx, a, action, rid);
          return {};
        }
        case "contract.save": {
          const {
            id: rid,
            assignedToId,
            monthlyCents,
            ...fields
          } = contractSchema.parse(raw);
          await memberExists(tx, tenantId, assignedToId);
          const data = {
            ...fields,
            ...(assignedToId !== undefined
              ? { assignedToId: assignedToId || null }
              : {}),
            ...(monthlyCents !== undefined
              ? { monthlyCents: monthlyCents === "" ? null : monthlyCents }
              : {}),
          };
          await clientExists(tx, tenantId, data.clientId);
          const r = rid
            ? (ensure(
                (
                  await tx.contract.updateMany({
                    where: { id: rid, tenantId },
                    data,
                  })
                ).count,
              ),
              { id: rid })
            : await tx.contract.create({ data: { tenantId, ...data } });
          await audit(tx, a, action, r.id);
          return r;
        }
        case "contract.renew": {
          const {
            id: rid,
            endAt,
            valueCents,
          } = z
            .object({
              id,
              endAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
              valueCents: cents,
            })
            .parse(raw);
          const old = await tx.contract.findUnique({
            where: { tenantId_id: { tenantId, id: rid } },
          });
          if (!old || old.status !== "ACTIVE")
            throw new AppError("Contrato ativo não encontrado.", 404);
          const startAt = new Date(old.endAt.getTime() + 86400000);
          const end = new Date(endAt + "T12:00:00-03:00");
          if (
            !Number.isFinite(+end) ||
            end.toISOString().slice(0, 10) !== endAt ||
            end < startAt
          )
            throw new AppError(
              "Informe um vencimento válido posterior ao contrato atual.",
            );
          ensure(
            (
              await tx.contract.updateMany({
                where: { id: rid, tenantId, status: "ACTIVE" },
                data: { status: "RENEWED" },
              })
            ).count,
          );
          const next = await tx.contract.create({
            data: {
              tenantId,
              clientId: old.clientId,
              title: old.title,
              valueCents,
              assignedToId: old.assignedToId,
              monthlyCents: null,
              reminderDays: old.reminderDays,
              startAt,
              endAt: end,
              notes: old.notes,
            },
          });
          await audit(tx, a, action, rid);
          return next;
        }
        case "proposalModel.save": {
          const { id: rid, ...data } = z
            .object({
              id: id.optional(),
              name: label,
              title: label,
              valueCents: cents,
              notes: z.string().trim().max(3000).default(""),
            })
            .parse(raw);
          if (
            !rid &&
            (await tx.proposalModel.count({ where: { tenantId } })) >= 50
          )
            throw new AppError("Limite de 50 modelos por empresa.", 409);
          if (rid)
            ensure(
              (
                await tx.proposalModel.updateMany({
                  where: { tenantId, id: rid },
                  data,
                })
              ).count,
            );
          const r = rid
            ? { id: rid }
            : await tx.proposalModel.create({ data: { tenantId, ...data } });
          await audit(tx, a, action, r.id);
          return r;
        }
        case "proposalModel.delete": {
          const { id: rid } = z.object({ id }).parse(raw);
          ensure(
            (
              await tx.proposalModel.deleteMany({
                where: { tenantId, id: rid },
              })
            ).count,
          );
          await audit(tx, a, action, rid);
          return {};
        }
        case "template.save": {
          const { id: rid, ...data } = templateSchema.parse(raw);
          const r = rid
            ? (ensure(
                (
                  await tx.template.updateMany({
                    where: { id: rid, tenantId },
                    data,
                  })
                ).count,
              ),
              { id: rid })
            : await tx.template.create({ data: { tenantId, ...data } });
          await audit(tx, a, action, r.id);
          return r;
        }
        case "client.delete":
        case "contact.delete":
        case "proposal.delete":
        case "contract.delete":
        case "template.delete": {
          const { id: rid } = z.object({ id }).parse(raw);
          const where = { id: rid, tenantId };
          const count =
            action === "client.delete"
              ? (await tx.client.deleteMany({ where })).count
              : action === "contact.delete"
                ? (await tx.contact.deleteMany({ where })).count
                : action === "proposal.delete"
                  ? (await tx.proposal.deleteMany({ where })).count
                  : action === "contract.delete"
                    ? (await tx.contract.deleteMany({ where })).count
                    : (await tx.template.deleteMany({ where })).count;
          ensure(count);
          await audit(tx, a, action, rid);
          return {};
        }
        case "team.add": {
          onlyOwner(a);
          if (a.demo)
            throw new AppError(
              "Criação de funcionários desativada na demonstração.",
              403,
            );
          const data = z.object({ name: label, email, password }).parse(raw);
          const u = await tx.user.create({
            data: {
              tenantId,
              name: data.name,
              email: data.email,
              passwordHash: await hashPassword(data.password),
              role: "STAFF",
            },
            select: { id: true },
          });
          await audit(tx, a, action, u.id);
          return u;
        }
        case "team.active": {
          onlyOwner(a);
          const { id: rid, active } = z
            .object({ id, active: z.boolean() })
            .parse(raw);
          ensure(
            (
              await tx.user.updateMany({
                where: { id: rid, tenantId, role: "STAFF" },
                data: { active },
              })
            ).count,
          );
          if (!active) await tx.session.deleteMany({ where: { userId: rid } });
          await audit(tx, a, action, rid);
          return {};
        }
        case "team.delete": {
          onlyOwner(a);
          const { id: rid } = z.object({ id }).parse(raw);
          await tx.proposal.updateMany({
            where: { tenantId, assignedToId: rid },
            data: { assignedToId: null },
          });
          await tx.contract.updateMany({
            where: { tenantId, assignedToId: rid },
            data: { assignedToId: null },
          });
          ensure(
            (
              await tx.user.deleteMany({
                where: { id: rid, tenantId, role: "STAFF" },
              })
            ).count,
          );
          await audit(tx, a, action, rid);
          return {};
        }
        case "tenant.update": {
          onlyOwner(a);
          const data = z.object({ name: label, sector }).parse(raw);
          await tx.tenant.update({ where: { id: tenantId }, data });
          await audit(tx, a, action, tenantId);
          return {};
        }
        case "tenant.delete": {
          onlyOwner(a);
          const { confirmation } = z
            .object({ confirmation: z.literal("EXCLUIR") })
            .parse(raw);
          void confirmation;
          await lockBilling(tx, tenantId);
          const t = await tx.tenant.findUniqueOrThrow({
            where: { id: tenantId },
            select: { stripeSubscription: true, stripeCheckoutSession: true },
          });
          if (t.stripeSubscription) {
            const subscription = await stripe().subscriptions.retrieve(
              t.stripeSubscription,
            );
            if (
              subscription.status !== "canceled" &&
              subscription.status !== "incomplete_expired"
            )
              throw new AppError(
                "Cancele a assinatura no Stripe antes da exclusão.",
              );
          } else if (t.stripeCheckoutSession) {
            const checkout = await stripe().checkout.sessions.retrieve(
              t.stripeCheckoutSession,
            );
            if (checkout.status === "complete")
              throw new AppError(
                "Aguarde o processamento da assinatura antes de excluir.",
              );
            if (checkout.status === "open")
              await stripe().checkout.sessions.expire(checkout.id);
          }
          await tx.tenant.delete({ where: { id: tenantId } });
          return {};
        }
        case "appointment.save": {
          const { id: rid, ...data } = z
            .object({
              id: id.optional(),
              clientId: id,
              title: label,
              dueAt: z
                .string()
                .datetime({ offset: true })
                .transform((v) => new Date(v)),
              notes: z.string().max(2000).default(""),
            })
            .parse(raw);
          await clientExists(tx, tenantId, data.clientId);
          if (rid)
            ensure(
              (
                await tx.appointment.updateMany({
                  where: { tenantId, id: rid },
                  data,
                })
              ).count,
            );
          const r = rid
            ? { id: rid }
            : await tx.appointment.create({ data: { tenantId, ...data } });
          await audit(tx, a, action, r.id);
          return r;
        }
        case "appointment.complete":
        case "appointment.delete": {
          const { id: rid } = z.object({ id }).parse(raw);
          ensure(
            action === "appointment.delete"
              ? (
                  await tx.appointment.deleteMany({
                    where: { tenantId, id: rid },
                  })
                ).count
              : (
                  await tx.appointment.updateMany({
                    where: { tenantId, id: rid },
                    data: { completedAt: new Date() },
                  })
                ).count,
          );
          await audit(tx, a, action, rid);
          return {};
        }
        case "automation.save": {
          onlyOwner(a);
          await automationAccess(tx, a, tenantId);
          const { id: rid, ...data } = z
            .object({
              id: id.optional(),
              name: label,
              trigger: z.enum(
                Object.keys(TRIGGERS) as [
                  keyof typeof TRIGGERS,
                  ...(keyof typeof TRIGGERS)[],
                ],
              ),
              days: z.number().int().min(0).max(365),
              enabled: z.boolean(),
              minValueCents: cents,
              businessHours: z.boolean(),
              action: z.enum(["REVIEW", "TASK"]),
              requiresConsent: z.boolean(),
            })
            .parse(raw);
          if (
            !rid &&
            (await tx.automationRule.count({ where: { tenantId } })) >= 25
          )
            throw new AppError("Limite de 25 regras por empresa.", 409);
          if (rid)
            ensure(
              (
                await tx.automationRule.updateMany({
                  where: { tenantId, id: rid },
                  data,
                })
              ).count,
            );
          const r = rid
            ? { id: rid }
            : await tx.automationRule.create({ data: { tenantId, ...data } });
          if (!data.enabled)
            await tx.automationRun.updateMany({
              where: {
                tenantId,
                ruleId: r.id,
                status: { in: ["PENDING", "READY"] },
              },
              data: { status: "CANCELLED", completedAt: new Date() },
            });
          await audit(tx, a, action, r.id);
          return r;
        }
        case "automation.run": {
          onlyOwner(a);
          await automationAccess(tx, a, tenantId);
          const generated = await evaluateAutomations(tx, tenantId);
          await audit(tx, a, action, String(generated));
          return { generated };
        }
        case "automation.resolve": {
          await automationAccess(tx, a, tenantId);
          const { id: rid, status } = z
            .object({ id, status: z.enum(["READY", "DONE", "CANCELLED"]) })
            .parse(raw);
          ensure(
            (
              await tx.automationRun.updateMany({
                where: {
                  tenantId,
                  id: rid,
                  status:
                    status === "READY"
                      ? "PENDING"
                      : { in: ["PENDING", "READY"] },
                },
                data: {
                  status,
                  completedAt: status === "READY" ? null : new Date(),
                },
              })
            ).count,
          );
          await audit(tx, a, action, rid);
          return {};
        }
        case "attachment.add": {
          const { clientId, name, mimeType, base64 } = z
            .object({
              clientId: id,
              name: z
                .string()
                .trim()
                .min(1)
                .max(120)
                .regex(/^[^/\\\x00-\x1f]+$/),
              mimeType: z.enum(["application/pdf", "image/png", "image/jpeg"]),
              base64: z
                .string()
                .min(8)
                .max(270000)
                .regex(/^[A-Za-z0-9+/]+={0,2}$/),
            })
            .parse(raw);
          await clientExists(tx, tenantId, clientId);
          const bytes = Buffer.from(base64, "base64");
          const valid =
            mimeType === "application/pdf"
              ? bytes.subarray(0, 5).toString() === "%PDF-"
              : mimeType === "image/png"
                ? bytes
                    .subarray(0, 8)
                    .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
                : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
          if (!valid || bytes.length > 200000)
            throw new AppError("Arquivo inválido ou maior que 200 KB.", 422);
          if ((await tx.attachment.count({ where: { tenantId } })) >= 20)
            throw new AppError("Limite de 20 anexos por empresa.", 409);
          const r = await tx.attachment.create({
            data: {
              tenantId,
              clientId,
              name,
              mimeType,
              bytes,
              size: bytes.length,
            },
            select: { id: true },
          });
          await audit(tx, a, action, r.id);
          return r;
        }
        case "attachment.get": {
          const { id: rid } = z.object({ id }).parse(raw);
          const r = await tx.attachment.findUnique({
            where: { tenantId_id: { tenantId, id: rid } },
          });
          if (!r) throw missing();
          return {
            name: r.name,
            mimeType: r.mimeType,
            base64: Buffer.from(r.bytes).toString("base64"),
          };
        }
        case "attachment.delete": {
          const { id: rid } = z.object({ id }).parse(raw);
          ensure(
            (await tx.attachment.deleteMany({ where: { tenantId, id: rid } }))
              .count,
          );
          await audit(tx, a, action, rid);
          return {};
        }
        case "billing.selectPlan": {
          onlyOwner(a);
          if (a.demo) throw new AppError("Indisponível na demonstração.", 403);
          const { planId } = z.object({ planId: id }).parse(raw);
          await lockBilling(tx, tenantId);
          const t = await tx.tenant.findUniqueOrThrow({
            where: { id: tenantId },
            include: { plan: true },
          });
          if (
            t.stripeSubscription ||
            t.stripeCheckoutSession ||
            t.billing === "ACTIVE" ||
            !t.plan?.code
          )
            throw new AppError(
              "Use o portal de cobrança ou fale com a administração. Nenhuma assinatura será alterada aqui.",
              409,
            );
          if (
            !(await tx.plan.findFirst({
              where: { id: planId, active: true, code: { not: null } },
            }))
          )
            throw missing();
          await tx.tenant.update({ where: { id: tenantId }, data: { planId } });
          await audit(tx, a, action, planId);
          return {};
        }
        case "import.csv": {
          const { kind, csv } = z
            .object({
              kind: z.enum(["clients", "proposals"]),
              csv: z.string().min(1).max(250000),
            })
            .parse(raw);
          const parsed = Papa.parse<Record<string, string>>(
            csv.replace(/^\uFEFF/, ""),
            {
              header: true,
              skipEmptyLines: "greedy",
              transformHeader: (v) => v.trim().toLowerCase(),
            },
          );
          if (
            parsed.errors.length ||
            parsed.data.length === 0 ||
            parsed.data.length > 500
          )
            throw new AppError(
              "CSV inválido. Utilize de 1 a 500 linhas e confira os cabeçalhos.",
            );
          const required =
            kind === "clients"
              ? ["nome"]
              : ["cliente", "titulo", "valor", "etapa"];
          if (!required.every((k) => parsed.meta.fields?.includes(k)))
            throw new AppError(
              "Cabeçalhos obrigatórios: " + required.join(", "),
            );
          let imported = 0,
            duplicates = 0;
          for (const [i, row] of parsed.data.entries()) {
            try {
              if (kind === "clients") {
                const data = clientSchema.parse({
                  name: row.nome,
                  district: row.bairro ?? "",
                  segment: row.segmento ?? "",
                  notes: row.observacoes ?? "",
                });
                const existing = await tx.client.findFirst({
                  where: {
                    tenantId,
                    name: { equals: data.name, mode: "insensitive" },
                  },
                });
                if (existing) duplicates++;
                if (existing)
                  await tx.client.update({ where: { id: existing.id }, data });
                else await tx.client.create({ data: { tenantId, ...data } });
              } else {
                const client = await tx.client.findFirst({
                  where: {
                    tenantId,
                    name: { equals: row.cliente?.trim(), mode: "insensitive" },
                  },
                });
                if (!client) throw new Error("Cliente não encontrado.");
                const amount = String(row.valor ?? "").trim();
                if (!/^\d+(?:[.,]\d{1,2})?$/.test(amount))
                  throw new Error("Valor inválido.");
                const stageMap: Record<string, (typeof STAGES)[number]> = {
                  nova: "NEW",
                  enviada: "SENT",
                  negociação: "NEGOTIATION",
                  fechada: "WON",
                  perdida: "LOST",
                  new: "NEW",
                  sent: "SENT",
                  negotiation: "NEGOTIATION",
                  won: "WON",
                  lost: "LOST",
                };
                const data = proposalSchema.parse({
                  clientId: client.id,
                  title: row.titulo,
                  valueCents: Math.round(
                    Number(amount.replace(",", ".")) * 100,
                  ),
                  stage: stageMap[row.etapa?.trim().toLowerCase()],
                  notes: row.observacoes ?? "",
                });
                const existing = await tx.proposal.findFirst({
                  where: { tenantId, clientId: client.id, title: data.title },
                });
                const values = {
                  clientId: data.clientId,
                  title: data.title,
                  valueCents: data.valueCents,
                  stage: data.stage,
                  notes: data.notes,
                  closedAt:
                    data.stage === "WON" || data.stage === "LOST"
                      ? existing?.stage === data.stage
                        ? existing.closedAt
                        : new Date()
                      : null,
                };
                if (existing) duplicates++;
                const saved = existing
                  ? await tx.proposal.update({
                      where: { id: existing.id },
                      data: {
                        ...values,
                        recoveredAt:
                          values.stage === "WON" && existing.recoveryStartedAt
                            ? (existing.recoveredAt ?? new Date())
                            : null,
                      },
                    })
                  : await tx.proposal.create({ data: { tenantId, ...values } });
                await revision(tx, a, tenantId, saved.id);
              }
              imported++;
            } catch {
              throw new AppError(
                "Erro na linha " +
                  (i + 2) +
                  ". Verifique os dados e se o cliente existe. Nenhuma linha foi gravada.",
              );
            }
          }
          await audit(tx, a, action, kind + ":" + imported);
          return { imported, duplicates };
        }
        default:
          throw new AppError("Ação desconhecida.", 404);
      }
    },
    { timeout: 20000 },
  );
}
