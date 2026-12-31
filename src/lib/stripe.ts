import Stripe from "stripe";
import { createHash } from "node:crypto";
import { db } from "./db";
import { Actor, AppError, onlyOwner } from "./auth";
import type { Prisma, Billing } from "@prisma/client";

export function stripe() {
  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET)
    throw new AppError("Pagamento online não configurado.", 503);
  if (
    /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY) &&
    process.env.STRIPE_ENABLE_LIVE !== "true"
  )
    throw new AppError(
      "Pagamento real bloqueado. Use modo de teste ou habilite explicitamente o ambiente real.",
      503,
    );
  return new Stripe(process.env.STRIPE_SECRET_KEY, {
    timeout: 7000,
    maxNetworkRetries: 0,
  });
}
// Locks only this tenant's billing operations; concurrent requests reuse the same Checkout.
export async function lockBilling(
  tx: Prisma.TransactionClient,
  tenantId: string,
) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${"cz-billing:" + tenantId}))::text`;
}
export async function checkout(a: Actor, interval: "month" | "year" = "month") {
  const tenantId = onlyOwner(a);
  if (a.demo) throw new AppError("Indisponível na demonstração.", 403);
  const st = stripe(),
    app = process.env.APP_URL;
  if (!app) throw new AppError("APP_URL não configurada.", 503);
  return db.$transaction(
    async (tx) => {
      await lockBilling(tx, tenantId);
      const t = await tx.tenant.findUniqueOrThrow({
        where: { id: tenantId },
        include: { plan: true },
      });
      if (
        !t.plan?.active ||
        !(interval === "year"
          ? t.plan.stripeAnnualPriceId && t.plan.annualCents
          : t.plan.stripePriceId) ||
        !t.active ||
        t.billing === "ACTIVE" ||
        t.stripeSubscription
      )
        throw new AppError("Plano indisponível ou assinatura já existente.");
      const plan = t.plan;
      const priceId =
        interval === "year" ? plan.stripeAnnualPriceId! : plan.stripePriceId!;
      const amount =
        interval === "year" ? plan.annualCents! : plan.monthlyCents;
      const fingerprint = createHash("sha256")
        .update(
          JSON.stringify([
            plan.id,
            plan.setupCents,
            plan.monthlyCents,
            plan.stripePriceId,
            plan.stripeSetupId,
            ...(interval === "year"
              ? ["year", plan.stripeAnnualPriceId, plan.annualCents]
              : []),
          ]),
        )
        .digest("hex")
        .slice(0, 24);
      // Retrieve the prior session, rather than creating another subscription on each click.
      if (t.stripeCheckoutSession) {
        const prior = await st.checkout.sessions.retrieve(
          t.stripeCheckoutSession,
        );
        if (prior.metadata?.tenantId !== tenantId)
          throw new AppError("Sessão de cobrança incompatível.", 409);
        if (prior.status === "complete")
          throw new AppError(
            "Pagamento em processamento. Aguarde a confirmação.",
            409,
          );
        if (prior.status === "open") {
          if (prior.metadata?.planFingerprint === fingerprint && prior.url)
            return { url: prior.url };
          await st.checkout.sessions.expire(prior.id);
        }
      }
      const recurring = await st.prices.retrieve(priceId);
      if (
        !recurring.active ||
        recurring.currency !== "brl" ||
        recurring.recurring?.interval !== interval ||
        recurring.recurring.interval_count !== 1 ||
        recurring.unit_amount !== amount
      )
        throw new AppError(
          "Preço recorrente Stripe incompatível com o plano.",
          409,
        );
      const items: Stripe.Checkout.SessionCreateParams.LineItem[] = [
        { price: recurring.id, quantity: 1 },
      ];
      if (plan.setupCents > 0) {
        if (!plan.stripeSetupId)
          throw new AppError("Configure o preço de implantação Stripe.");
        const setup = await st.prices.retrieve(plan.stripeSetupId);
        if (
          !setup.active ||
          setup.currency !== "brl" ||
          setup.type !== "one_time" ||
          setup.unit_amount !== plan.setupCents
        )
          throw new AppError("Preço de implantação Stripe incompatível.", 409);
        items.push({ price: setup.id, quantity: 1 });
      }
      const idempotencyKey = createHash("sha256")
        .update(
          [tenantId, fingerprint, t.stripeCheckoutSession ?? "initial"].join(
            ":",
          ),
        )
        .digest("hex");
      const s = await st.checkout.sessions.create(
        {
          mode: "subscription",
          line_items: items,
          client_reference_id: tenantId,
          metadata: { tenantId, planFingerprint: fingerprint },
          subscription_data: { metadata: { tenantId } },
          ...(t.stripeCustomer
            ? { customer: t.stripeCustomer }
            : { customer_email: a.email }),
          success_url: app + "/app?payment=received",
          cancel_url: app + "/app?payment=cancelled",
        },
        { idempotencyKey: "cz-" + idempotencyKey },
      );
      if (s.status === "complete")
        throw new AppError(
          "Pagamento em processamento. Aguarde a confirmação.",
          409,
        );
      if (s.status !== "open" || !s.url)
        throw new AppError("Não foi possível iniciar o Checkout.", 502);
      await tx.tenant.update({
        where: { id: tenantId },
        data: { stripeCheckoutSession: s.id },
      });
      await tx.audit.create({
        data: {
          tenantId,
          actorId: a.id,
          action: "billing.checkout",
          target: tenantId,
        },
      });
      return { url: s.url };
    },
    { timeout: 45000, maxWait: 12000 },
  );
}
export async function portal(a: Actor) {
  const tid = onlyOwner(a);
  if (a.demo) throw new AppError("Indisponível na demonstração.", 403);
  const t = await db.tenant.findUniqueOrThrow({ where: { id: tid } });
  if (!t.stripeCustomer || !process.env.APP_URL)
    throw new AppError("Não há cliente Stripe vinculado.");
  const s = await stripe().billingPortal.sessions.create({
    customer: t.stripeCustomer,
    return_url: process.env.APP_URL + "/app",
  });
  return { url: s.url };
}
export function statusToBilling(s: Stripe.Subscription.Status): Billing {
  if (s === "active" || s === "trialing") return "ACTIVE";
  if (s === "canceled" || s === "incomplete_expired") return "CANCELLED";
  if (s === "past_due" || s === "unpaid") return "OVERDUE";
  return "PENDING";
}
export async function processStripeEvent(event: Stripe.Event) {
  let tid: string | undefined, subId: string | undefined;
  if (event.type === "checkout.session.completed") {
    const s = event.data.object;
    tid = s.metadata?.tenantId;
    if (s.mode === "subscription" && typeof s.subscription === "string")
      subId = s.subscription;
  } else if (
    event.type === "customer.subscription.updated" ||
    event.type === "customer.subscription.deleted" ||
    event.type === "customer.subscription.created"
  ) {
    const s = event.data.object;
    tid = s.metadata.tenantId;
    subId = s.id;
  }
  if (!tid || !subId) return;
  const tenantId = tid,
    subscriptionId = subId;
  await db.$transaction(
    async (tx) => {
      await lockBilling(tx, tenantId);
      const inserted = await tx.stripeEvent.createMany({
        data: [{ id: event.id }],
        skipDuplicates: true,
      });
      if (!inserted.count) return;
      const t = await tx.tenant.findUnique({ where: { id: tenantId } });
      if (
        !t ||
        t.demo ||
        (t.stripeSubscription && t.stripeSubscription !== subscriptionId)
      )
        return;
      // Events may be delivered out of order. Read current provider state under the tenant lock.
      const s = await stripe().subscriptions.retrieve(subscriptionId);
      if (s.metadata.tenantId !== tenantId || typeof s.customer !== "string")
        throw new AppError("Assinatura sem vínculo válido.", 409);
      await tx.tenant.update({
        where: { id: tenantId },
        data: {
          stripeSubscription: s.id,
          stripeCustomer: s.customer,
          billing: statusToBilling(s.status),
        },
      });
      await tx.audit.create({
        data: {
          tenantId,
          actorId: "stripe",
          action: "billing.webhook",
          target: tenantId,
        },
      });
    },
    { timeout: 20000, maxWait: 12000 },
  );
}

export async function invoices(a: Actor) {
  const tenantId = onlyOwner(a);
  if (a.demo) throw new AppError("Indisponível na demonstração.", 403);
  const t = await db.tenant.findUniqueOrThrow({ where: { id: tenantId } });
  if (!t.stripeCustomer)
    throw new AppError("Não há cliente Stripe vinculado.", 404);
  const page = await stripe().invoices.list({
    customer: t.stripeCustomer,
    limit: 50,
  });
  return page.data.map((i) => ({
    id: i.id,
    number: i.number,
    status: i.status,
    amountPaid: i.amount_paid,
    amountDue: i.amount_due,
    currency: i.currency,
    createdAt: new Date(i.created * 1000).toISOString(),
    url: i.hosted_invoice_url,
  }));
}
