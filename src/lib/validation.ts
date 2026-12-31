import { z } from "zod";
import { STAGES, SECTORS } from "./domain";
export const id = z.string().min(1).max(80);
export const label = z.string().trim().min(1, "Campo obrigatório.").max(160);
export const notes = z.string().trim().max(3000).default("");
export const email = z.email().trim().toLowerCase().max(254);
export const optionalEmail = z.union([email, z.literal("")]).default("");
export const password = z
  .string()
  .min(12, "Use ao menos 12 caracteres.")
  .max(128);
export const cents = z.number().int().min(0).max(2000000000);
export const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(s + "T12:00:00-03:00");
    return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s;
  }, "Data inválida.")
  .transform((s) => new Date(s + "T12:00:00-03:00"));
export const sector = z.enum(SECTORS as [string, ...string[]]);
export const phone = z
  .string()
  .trim()
  .max(30)
  .refine(
    (v) =>
      v === "" ||
      /^(?:\+?55)?\s*\(?\d{2}\)?[\s.\-]*\d{4,5}[\s.\-]*\d{4}$/.test(v),
    "Telefone brasileiro inválido.",
  )
  .default("");
export const clientSchema = z.object({
  id: id.optional(),
  name: label,
  district: z.string().trim().max(120).default(""),
  segment: z.string().trim().max(120).default(""),
  notes,
  tags: z.string().trim().max(300).optional(),
  customData: z.string().trim().max(2000).optional(),
});
export const contactSchema = z.object({
  id: id.optional(),
  clientId: id,
  name: label,
  email: optionalEmail,
  phone,
  job: z.string().trim().max(120).default(""),
  consent: z.boolean().optional(),
});
export const proposalSchema = z.object({
  id: id.optional(),
  clientId: id,
  title: label,
  valueCents: cents,
  stage: z.enum(STAGES),
  assignedToId: z.union([id, z.literal(""), z.null()]).optional(),
  nextContactAt: z.union([date, z.literal(""), z.null()]).optional(),
  notes,
});
export const contractSchema = z
  .object({
    id: id.optional(),
    clientId: id,
    title: label,
    valueCents: cents,
    monthlyCents: z.union([cents, z.null(), z.literal("")]).optional(),
    assignedToId: z.union([id, z.literal(""), z.null()]).optional(),
    reminderDays: z.number().int().min(1).max(365).optional(),
    startAt: date,
    endAt: date,
    status: z.enum(["ACTIVE", "RENEWED", "CANCELLED"]),
    notes,
  })
  .refine(
    (v) => v.endAt >= v.startAt,
    "O vencimento deve ser posterior ao início.",
  );
export const templateSchema = z.object({
  id: id.optional(),
  title: label,
  body: z.string().trim().min(1).max(1800),
});
