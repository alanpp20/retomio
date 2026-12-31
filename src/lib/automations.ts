import { db } from "./db";
import { daysBetween, isOpen, money } from "./domain";
import { lastClientActivity } from "./intelligence";
import { featureAllowed } from "./plans";
import type { Prisma } from "@prisma/client";
export const TRIGGERS = {
  STALE: "Proposta sem resposta",
  SECOND: "Segundo acompanhamento",
  EXPIRING: "Contrato próximo ao vencimento",
  INACTIVE: "Cliente inativo",
  LOST: "Negociação perdida",
} as const;
export type Trigger = keyof typeof TRIGGERS;
export function inBusinessHours(now: Date) {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const day = p.find((x) => x.type === "weekday")?.value,
    h = Number(p.find((x) => x.type === "hour")?.value);
  return !["Sat", "Sun"].includes(day ?? "") && h >= 8 && h < 18;
}
// Internal queue only. No provider is called, even for approved items.
export async function evaluateAutomations(
  tx: Prisma.TransactionClient,
  tenantId: string,
  now = new Date(),
) {
  const tenant = await tx.tenant.findUniqueOrThrow({
    where: { id: tenantId },
    select: {
      active: true,
      demo: true,
      billing: true,
      trialEndsAt: true,
      plan: { select: { code: true } },
    },
  });
  if (
    !tenant.active ||
    !featureAllowed(
      tenant.plan?.code,
      "automation",
      tenant.demo ||
        (tenant.billing === "TRIAL" &&
          !!tenant.trialEndsAt &&
          tenant.trialEndsAt > now),
      tenant.billing === "ACTIVE",
    )
  )
    return 0;
  const [rules, proposals, contracts, clients, contacts] = await Promise.all([
    tx.automationRule.findMany({
      where: { tenantId, enabled: true },
      take: 25,
    }),
    tx.proposal.findMany({
      where: { tenantId },
      take: 1000,
      orderBy: { updatedAt: "desc" },
    }),
    tx.contract.findMany({
      where: { tenantId },
      take: 1000,
      orderBy: { endAt: "asc" },
    }),
    tx.client.findMany({
      where: { tenantId },
      take: 1000,
      orderBy: { createdAt: "desc" },
    }),
    tx.contact.findMany({
      where: { tenantId, consentAt: { not: null } },
      select: { clientId: true },
      take: 5000,
    }),
  ]);
  const consent = new Set(contacts.map((c) => c.clientId)),
    names = new Map(clients.map((c) => [c.id, c.name]));
  const rows: Prisma.AutomationRunCreateManyInput[] = [];
  for (const rule of rules) {
    if (rule.businessHours && !inBusinessHours(now)) continue;
    const add = (
      type: string,
      id: string,
      clientId: string,
      title: string,
      value: number,
      event: Date,
      detail: string,
    ) => {
      if (value < rule.minValueCents || rows.length >= 1000) return;
      if (rule.requiresConsent && !consent.has(clientId)) return;
      rows.push({
        tenantId,
        ruleId: rule.id,
        dedupKey: [rule.id, type, id, event.toISOString()].join(":"),
        targetId: id,
        targetType: type,
        title: (names.get(clientId) ?? "Cliente") + " · " + title,
        detail,
        status: rule.action === "TASK" ? "READY" : "PENDING",
      });
    };
    if (["STALE", "SECOND", "LOST"].includes(rule.trigger)) {
      for (const p of proposals) {
        const elapsed = -daysBetween(p.lastContactAt, now);
        if (
          rule.trigger === "LOST"
            ? p.stage === "LOST" &&
              p.closedAt &&
              -daysBetween(p.closedAt, now) >= rule.days
            : isOpen(p.stage) &&
              p.stage !== "NEW" &&
              elapsed >= rule.days &&
              (rule.trigger !== "SECOND" || !!p.recoveryStartedAt)
        ) {
          add(
            "proposal",
            p.id,
            p.clientId,
            p.title,
            p.valueCents,
            rule.trigger === "LOST" ? p.closedAt! : p.lastContactAt,
            `${TRIGGERS[rule.trigger as Trigger]} · ${money(p.valueCents)} · Revisar e definir próximo contato.`,
          );
        }
      }
    } else if (rule.trigger === "EXPIRING") {
      for (const c of contracts)
        if (c.status === "ACTIVE" && daysBetween(c.endAt, now) <= rule.days)
          add(
            "contract",
            c.id,
            c.clientId,
            c.title,
            c.valueCents,
            c.endAt,
            "Revisar condições e agendar renovação.",
          );
    } else if (rule.trigger === "INACTIVE") {
      for (const c of clients) {
        const last = lastClientActivity(c, proposals, contracts);
        if (-daysBetween(last, now) >= rule.days)
          add(
            "client",
            c.id,
            c.id,
            "Reativação",
            0,
            last,
            "Confirmar se o cliente ainda possui uma necessidade comercial.",
          );
      }
    }
  }
  if (!rows.length) return 0;
  return (
    await tx.automationRun.createMany({ data: rows, skipDuplicates: true })
  ).count;
}
export async function scheduledSweep() {
  // Opt-in is checked at the entry point. Limit tenants per execution to avoid unbounded runtime.
  const tenants = await db.tenant.findMany({
    where: {
      active: true,
      demo: false,
      automationRules: { some: { enabled: true } },
    },
    select: { id: true },
    take: 20,
    orderBy: [
      { automationSweepAt: { sort: "asc", nulls: "first" } },
      { id: "asc" },
    ],
  });
  let created = 0,
    failed = 0;
  const start = Date.now();
  for (const t of tenants) {
    if (Date.now() - start > 18000) break;
    try {
      await db.tenant.update({
        where: { id: t.id },
        data: { automationSweepAt: new Date() },
      });
      created += await db.$transaction((tx) => evaluateAutomations(tx, t.id), {
        timeout: 7000,
      });
    } catch {
      failed++;
      await db.audit
        .create({
          data: {
            tenantId: t.id,
            actorId: "retomio-scheduler",
            action: "automation.sweepFailed",
            target: t.id,
          },
        })
        .catch(() => {});
    }
  }
  return { created, failed };
}
