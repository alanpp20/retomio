import { stripe, processStripeEvent } from "@/lib/stripe";
export async function POST(req: Request) {
  const signature = req.headers.get("stripe-signature");
  if (!signature || !process.env.STRIPE_WEBHOOK_SECRET)
    return new Response("Webhook não configurado", { status: 400 });
  try {
    const st = stripe();
    const raw = await req.text();
    if (raw.length > 1000000)
      return new Response("Payload excessivo", { status: 413 });
    let event;
    try {
      event = st.webhooks.constructEvent(
        raw,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET,
      );
    } catch {
      return new Response("Assinatura inválida", { status: 400 });
    }
    await processStripeEvent(event);
    return Response.json({ received: true });
  } catch {
    return new Response("Falha ao processar", { status: 500 });
  }
}
