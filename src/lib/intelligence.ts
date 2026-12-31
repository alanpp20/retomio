import { daysBetween, isOpen, isStale, money } from "./domain";
export type Opportunity = {
  id: string;
  clientId: string;
  title: string;
  valueCents: number;
  stage: string;
  lastContactAt: string | Date;
  nextContactAt?: string | Date | null;
  createdAt: string | Date;
  closedAt?: string | Date | null;
  notes: string;
  assignedToId?: string | null;
  recoveredAt?: string | Date | null;
};
export type Renewal = {
  id: string;
  clientId: string;
  title: string;
  valueCents: number;
  monthlyCents?: number | null;
  status: string;
  startAt: string | Date;
  endAt: string | Date;
  createdAt: string | Date;
  reminderDays?: number;
  assignedToId?: string | null;
};
export type Customer = {
  id: string;
  name: string;
  segment: string;
  createdAt: string | Date;
};
export function scoreOpportunity(p: Opportunity, now = new Date()) {
  if (!isOpen(p.stage))
    return {
      score: 0,
      reasons: ["Oportunidade encerrada"],
      next: "Consultar histórico",
    };
  const days = Math.max(0, -daysBetween(p.lastContactAt, now));
  const reasons: string[] = [];
  let score = 10;
  const inactivity = Math.min(30, days * 3);
  score += inactivity;
  if (inactivity)
    reasons.push(days + " dias sem contato (+" + inactivity + ")");
  if (p.stage === "NEGOTIATION") {
    score += 25;
    reasons.push("Em negociação (+25)");
  } else if (p.stage === "SENT") {
    score += 15;
    reasons.push("Proposta enviada (+15)");
  }
  if (p.nextContactAt && daysBetween(p.nextContactAt, now) <= 0) {
    score += 25;
    reasons.push("Retorno programado vencido (+25)");
  }
  const impact = p.valueCents >= 1000000 ? 10 : p.valueCents >= 300000 ? 5 : 0;
  score += impact;
  if (impact) reasons.push("Valor da oportunidade (+" + impact + ")");
  return {
    score: Math.min(100, score),
    reasons: reasons.length ? reasons : ["Oportunidade aberta (+10)"],
    next:
      p.stage === "NEW"
        ? "Confirmar escopo e enviar proposta"
        : p.stage === "SENT"
          ? "Confirmar recebimento e combinar retorno"
          : "Perguntar sobre dúvidas e decisão",
  };
}
export function renewalDue(c: Renewal, now = new Date()) {
  return (
    c.status === "ACTIVE" && daysBetween(c.endAt, now) <= (c.reminderDays ?? 30)
  );
}
export function metrics(
  proposals: Opportunity[],
  contracts: Renewal[],
  period: number,
  now = new Date(),
) {
  const inPeriod = (value: string | Date | null | undefined) =>
    !!value &&
    (period === 0 || daysBetween(value, now) >= -period) &&
    daysBetween(value, now) <= 0;
  const opened = proposals.filter(
    (p) => isOpen(p.stage) && inPeriod(p.createdAt),
  );
  const closed = proposals.filter(
    (p) => p.stage === "WON" && inPeriod(p.closedAt),
  );
  const lost = proposals.filter(
    (p) => p.stage === "LOST" && inPeriod(p.closedAt),
  );
  const recovered = closed.filter(
    (p) => p.recoveredAt && inPeriod(p.recoveredAt),
  );
  const active = contracts.filter(
    (c) =>
      c.status === "ACTIVE" &&
      daysBetween(c.startAt, now) <= 0 &&
      daysBetween(c.endAt, now) >= 0 &&
      c.monthlyCents != null,
  );
  const sum = (rows: { valueCents: number }[]) =>
    rows.reduce((s, p) => s + p.valueCents, 0);
  return {
    potential: sum(opened),
    closed: sum(closed),
    recovered: sum(recovered),
    mrr: active.reduce((s, c) => s + (c.monthlyCents ?? 0), 0),
    mrrCount: active.length,
    stale: opened.filter((p) => isStale(p, now)).length,
    expiring: contracts.filter((c) => renewalDue(c, now)).length,
    conversion:
      closed.length + lost.length
        ? (closed.length / (closed.length + lost.length)) * 100
        : null,
    ticket: closed.length ? Math.round(sum(closed) / closed.length) : null,
    cycle: closed.length
      ? closed.reduce(
          (s, p) => s + Math.max(0, daysBetween(p.closedAt!, p.createdAt)),
          0,
        ) / closed.length
      : null,
    closedCount: closed.length,
    openCount: opened.length,
  };
}
export function lastClientActivity(
  client: Customer,
  proposals: Opportunity[],
  contracts: Renewal[],
) {
  const dates = [
    client.createdAt,
    ...proposals
      .filter((p) => p.clientId === client.id)
      .map((p) => p.lastContactAt),
    ...contracts
      .filter((c) => c.clientId === client.id)
      .map((c) => c.createdAt),
  ];
  return new Date(Math.max(...dates.map((d) => +new Date(d))));
}
export function identifyObjections(notes: string) {
  const normalized = notes
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return (
    [
      ["preco", "Preço mencionado"],
      ["orcamento", "Orçamento mencionado"],
      ["prazo", "Prazo mencionado"],
      ["concorrente", "Concorrência mencionada"],
      ["aprovacao", "Aprovação mencionada"],
    ] as const
  )
    .filter(([k]) => normalized.includes(k))
    .map(([, v]) => v);
}
export function suggestedMessage(p: Opportunity, customer: string) {
  return `Olá! Tudo bem? Estou retomando a proposta "${p.title}" para ${customer}, no valor de ${money(p.valueCents)}. Gostaria de confirmar se podemos avançar ou se há algum ponto que precisa ser esclarecido. Qual seria um bom momento para conversar?`;
}
export function weeklySummary(
  proposals: Opportunity[],
  contracts: Renewal[],
  now = new Date(),
) {
  const m = metrics(proposals, contracts, 7, now);
  return `Últimos 7 dias: ${m.closedCount} negócios ganhos (${money(m.closed)}), ${money(m.recovered)} em receita recuperada registrada e ${m.openCount} propostas abertas no período. Hoje há ${contracts.filter((c) => renewalDue(c, now)).length} contratos com renovação pendente e ${proposals.filter((p) => isStale(p, now)).length} propostas que precisam de retorno.`;
}
