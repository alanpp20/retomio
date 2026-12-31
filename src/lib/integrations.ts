import { AppError } from "./auth";
// These provider adapters are server-only and must be invoked only by a separately
// authorized flow. The automation worker does not call them.
export async function commercialAI(aggregate: string, send = fetch) {
  if (
    process.env.RETOMIO_AI_ENABLED !== "true" ||
    !process.env.OPENAI_API_KEY ||
    !process.env.RETOMIO_AI_MODEL
  )
    throw new AppError("IA externa não configurada.", 503);
  const response = await send("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.OPENAI_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.RETOMIO_AI_MODEL,
      store: false,
      instructions:
        "Você é um analista comercial. Responda em português brasileiro, em até três recomendações concisas e prudentes. Use apenas os indicadores agregados fornecidos; não invente valores, previsões, clientes ou taxas. Não garanta resultados.",
      input: aggregate,
      max_output_tokens: 700,
    }),
    signal: AbortSignal.timeout(16000),
  });
  if (!response.ok)
    throw new AppError(
      "IA externa indisponível. Use o relatório determinístico.",
      502,
    );
  const body = (await response.json()) as {
    output?: { type: string; content?: { type: string; text?: string }[] }[];
  };
  const result = (body.output ?? [])
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content ?? [])
    .filter((item) => item.type === "output_text")
    .map((item) => item.text ?? "")
    .join("\n")
    .trim();
  if (!result)
    throw new AppError("O provedor não retornou uma análise utilizável.", 502);
  return result.slice(0, 8000);
}
export type ApprovedTemplateMessage = {
  to: string;
  template: string;
  language: string;
  consent: boolean;
  approved: boolean;
  executionId: string;
};
// Preparation only: use an approved Meta template; do not wire to scheduling until
// per-tenant WhatsApp onboarding, persistent dispatch claims and status webhooks exist.
export async function sendWhatsAppTemplate(
  message: ApprovedTemplateMessage,
  send = fetch,
) {
  if (!message.consent || !message.approved)
    throw new AppError("Consentimento e aprovação necessários.", 403);
  if (
    process.env.RETOMIO_WHATSAPP_ENABLED !== "true" ||
    !process.env.WHATSAPP_ACCESS_TOKEN ||
    !/^\d+$/.test(process.env.WHATSAPP_PHONE_NUMBER_ID ?? "") ||
    !/^v\d+\.\d+$/.test(process.env.WHATSAPP_GRAPH_VERSION ?? "")
  )
    throw new AppError("WhatsApp Business Cloud API não configurada.", 503);
  if (
    !/^55\d{10,11}$/.test(message.to) ||
    !/^\w{1,128}$/.test(message.template) ||
    !/^\w{2,12}$/.test(message.language) ||
    !message.executionId
  )
    throw new AppError("Modelo ou destino inválido.", 422);
  const response = await send(
    "https://graph.facebook.com/" +
      process.env.WHATSAPP_GRAPH_VERSION +
      "/" +
      process.env.WHATSAPP_PHONE_NUMBER_ID +
      "/messages",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.WHATSAPP_ACCESS_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: message.to,
        type: "template",
        template: {
          name: message.template,
          language: { code: message.language },
        },
      }),
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok)
    throw new AppError(
      "Falha de envio ou resposta inconclusiva. Verifique o provedor antes de repetir.",
      502,
    );
  const body = (await response.json()) as { messages?: { id: string }[] };
  if (!body.messages?.[0]?.id)
    throw new AppError("Envio sem confirmação do provedor.", 502);
  return { id: body.messages[0].id, executionId: message.executionId };
}
export interface PaymentProvider {
  // Only implement after the provider onboarding and signed webhook reconciliation.
  createSubscription(input: {
    tenantId: string;
    planId: string;
    interval: "month" | "year";
    idempotencyKey: string;
  }): Promise<{ checkoutUrl: string; providerId: string }>;
}
export interface SignatureProvider {
  createEnvelope(input: {
    tenantId: string;
    proposalRevisionId: string;
    document: Uint8Array;
    signers: { name: string; email: string }[];
    idempotencyKey: string;
  }): Promise<{ providerId: string; status: "pending" }>;
}
