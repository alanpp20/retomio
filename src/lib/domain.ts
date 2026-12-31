export const STAGES = ["NEW", "SENT", "NEGOTIATION", "WON", "LOST"] as const;
export const STAGE_NAMES = {
  NEW: "Nova",
  SENT: "Enviada",
  NEGOTIATION: "Negociação",
  WON: "Fechada",
  LOST: "Perdida",
};
export const CONTRACT_NAMES = {
  ACTIVE: "Ativo",
  RENEWED: "Renovado",
  CANCELLED: "Cancelado",
};
export const BILLING_NAMES = {
  TRIAL: "Avaliação",
  PENDING: "Pendente",
  ACTIVE: "Em dia",
  OVERDUE: "Em atraso",
  CANCELLED: "Cancelado",
};
export const ROLE_NAMES = {
  OWNER: "Gestor",
  STAFF: "Equipe",
  ADMIN: "Administrador",
};
export const SECTORS = [
  "Climatização",
  "Manutenção predial",
  "Elevadores",
  "Facilities",
  "Outro",
];
export const money = (cents: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    cents / 100,
  );
export const dateLabel = (value: string | Date) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
export const dayKey = (value: string | Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
export const daysBetween = (
  date: string | Date,
  now: string | Date = new Date(),
) =>
  Math.round((Date.parse(dayKey(date)) - Date.parse(dayKey(now))) / 86400000);
export const isOpen = (stage: string) => stage !== "WON" && stage !== "LOST";
export const isStale = (
  p: {
    stage: string;
    lastContactAt: string | Date;
    nextContactAt?: string | Date | null;
  },
  now: Date = new Date(),
) =>
  isOpen(p.stage) &&
  ((p.stage !== "NEW" && daysBetween(p.lastContactAt, now) <= -7) ||
    (!!p.nextContactAt && daysBetween(p.nextContactAt, now) <= 0));
export const isExpiring = (
  c: { status: string; endAt: string | Date; reminderDays?: number },
  now: Date = new Date(),
) =>
  c.status === "ACTIVE" && daysBetween(c.endAt, now) <= (c.reminderDays ?? 30);
export function renderTemplate(text: string, vars: Record<string, string>) {
  return text.replace(
    /\{\{(cliente|contato|proposta|valor|empresa)\}\}/g,
    (_, k: string) => vars[k] ?? "",
  );
}
export function whatsappLink(phone: string, message: string) {
  const digits = phone.replace(/\D/g, "");
  const full =
    digits.length === 10 || digits.length === 11 ? "55" + digits : digits;
  if (!/^55\d{10,11}$/.test(full))
    throw new Error("Informe um telefone brasileiro válido.");
  return "https://wa.me/" + full + "?text=" + encodeURIComponent(message);
}
