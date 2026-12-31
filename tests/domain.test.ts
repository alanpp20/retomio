import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isStale,
  isExpiring,
  renderTemplate,
  whatsappLink,
  daysBetween,
} from "../src/lib/domain";
import { proposalSchema, contractSchema } from "../src/lib/validation";
const now = new Date("2026-12-29T12:00:00-03:00");
test("limite de sete dias para propostas enviadas e datas de follow-up", () => {
  assert.equal(
    isStale({ stage: "SENT", lastContactAt: "2026-12-22T12:00:00-03:00" }, now),
    true,
  );
  assert.equal(
    isStale({ stage: "SENT", lastContactAt: "2026-12-23T12:00:00-03:00" }, now),
    false,
  );
  assert.equal(
    isStale({ stage: "WON", lastContactAt: "2026-12-01T12:00:00-03:00" }, now),
    false,
  );
  assert.equal(
    isStale({ stage: "NEW", lastContactAt: now, nextContactAt: now }, now),
    true,
  );
});
test("renovações incluem vencidos e 30 dias; excluem histórico", () => {
  assert.equal(
    isExpiring({ status: "ACTIVE", endAt: "2027-01-28T12:00:00-03:00" }, now),
    true,
  );
  assert.equal(
    isExpiring({ status: "ACTIVE", endAt: "2027-01-29T12:00:00-03:00" }, now),
    false,
  );
  assert.equal(isExpiring({ status: "RENEWED", endAt: now }, now), false);
  assert.equal(daysBetween("2026-12-28T12:00:00-03:00", now), -1);
});
test("mensagem interpolada e telefone brasileiro normalizado", () => {
  assert.equal(
    renderTemplate("Olá {{contato}}, {{proposta}} / {{valor}}", {
      contato: "Ana",
      proposta: "PMOC",
      valor: "R$ 10",
    }),
    "Olá Ana, PMOC / R$ 10",
  );
  assert.equal(
    whatsappLink("(21) 99999-9999", "Olá & tudo?"),
    "https://wa.me/5521999999999?text=Ol%C3%A1%20%26%20tudo%3F",
  );
  assert.throws(() => whatsappLink("abc", "texto"));
});
test("valores negativos e datas inválidas são rejeitados", () => {
  assert.equal(
    proposalSchema.safeParse({
      clientId: "x",
      title: "PMOC",
      valueCents: -1,
      stage: "NEW",
    }).success,
    false,
  );
  assert.equal(
    contractSchema.safeParse({
      clientId: "x",
      title: "PMOC",
      valueCents: 100,
      startAt: "2026-12-31",
      endAt: "2026-12-30",
      status: "ACTIVE",
    }).success,
    false,
  );
  assert.equal(
    contractSchema.safeParse({
      clientId: "x",
      title: "PMOC",
      valueCents: 100,
      startAt: "2026-02-30",
      endAt: "2026-12-30",
      status: "ACTIVE",
    }).success,
    false,
  );
});
test("mapeia estado de assinatura Stripe sem tratar pendente como pago", async () => {
  const { statusToBilling } = await import("../src/lib/stripe");
  assert.equal(statusToBilling("active"), "ACTIVE");
  assert.equal(statusToBilling("incomplete"), "PENDING");
  assert.equal(statusToBilling("past_due"), "OVERDUE");
  assert.equal(statusToBilling("canceled"), "CANCELLED");
});

import {
  metrics,
  scoreOpportunity,
  identifyObjections,
} from "../src/lib/intelligence";
import { featureAllowed } from "../src/lib/plans";
test("receita real, recuperação, taxa de conversão e recorrência sem inferências", () => {
  const base = {
    id: "p",
    clientId: "c",
    title: "PMOC",
    notes: "",
    valueCents: 100000,
    createdAt: "2026-12-01T15:00:00Z",
    lastContactAt: "2026-12-18T15:00:00Z",
  };
  const proposals = [
    { ...base, stage: "SENT" },
    { ...base, id: "won", stage: "WON", closedAt: now, recoveredAt: now },
    { ...base, id: "lost", stage: "LOST", closedAt: now },
  ];
  const contracts = [
    {
      id: "c1",
      clientId: "c",
      title: "Mensal",
      valueCents: 120000,
      monthlyCents: 10000,
      status: "ACTIVE",
      startAt: "2026-12-01T15:00:00Z",
      endAt: "2027-01-20T15:00:00Z",
      createdAt: now,
    },
    {
      id: "c2",
      clientId: "c",
      title: "Sem mensalidade",
      valueCents: 900000,
      status: "ACTIVE",
      startAt: "2026-12-01T15:00:00Z",
      endAt: "2027-06-20T15:00:00Z",
      createdAt: now,
    },
  ];
  const m = metrics(proposals, contracts, 30, now);
  assert.equal(m.potential, 100000);
  assert.equal(m.closed, 100000);
  assert.equal(m.recovered, 100000);
  assert.equal(m.mrr, 10000);
  assert.equal(m.mrrCount, 1);
  assert.equal(m.conversion, 50);
  assert.equal(m.ticket, 100000);
  assert.equal(m.cycle, 28);
  assert.equal(m.stale, 1);
  assert.equal(m.expiring, 1);
  assert.equal(metrics([], [], 30, now).conversion, null);
  assert.equal(
    scoreOpportunity(
      {
        ...base,
        stage: "NEGOTIATION",
        nextContactAt: now,
        valueCents: 1000000,
      },
      now,
    ).score,
    100,
  );
  assert.equal(scoreOpportunity({ ...base, stage: "WON" }, now).score, 0);
  assert.deepEqual(identifyObjections("Preço e aprovação"), [
    "Preço mencionado",
    "Aprovação mencionada",
  ]);
});
test("planos novos restringem automação sem remover acesso dos planos legados", () => {
  assert.equal(featureAllowed("essential", "intelligence"), false);
  assert.equal(featureAllowed("professional", "automation"), false);
  assert.equal(featureAllowed("business", "automation"), true);
  assert.equal(featureAllowed("essential", "automation", true), true);
  assert.equal(featureAllowed(null, "automation"), true);
});
test("plano premium escolhido não equivale a pagamento confirmado", () => {
  assert.equal(featureAllowed("business", "automation", false, false), false);
  assert.equal(featureAllowed("business", "automation", true, false), true);
  assert.equal(featureAllowed("business", "automation", false, true), true);
});
