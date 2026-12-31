import { db } from "./db";
import { Actor, tenantOf, onlyAdmin } from "./auth";
export async function workspace(a: Actor) {
  const tenantId = tenantOf(a);
  const [
    tenant,
    clients,
    contacts,
    proposals,
    contracts,
    templates,
    team,
    audit,
    members,
    rules,
    runs,
    appointments,
    revisions,
    attachments,
    plans,
    proposalModels,
  ] = await Promise.all([
    db.tenant.findUniqueOrThrow({
      where: { id: tenantId },
      select: {
        id: true,
        name: true,
        sector: true,
        demo: true,
        billing: true,
        trialEndsAt: true,
        stripeCustomer: true,
        stripeSubscription: true,
        plan: {
          select: {
            id: true,
            code: true,
            annualCents: true,
            name: true,
            setupCents: true,
            monthlyCents: true,
            stripePriceId: true,
            stripeAnnualPriceId: true,
          },
        },
      },
    }),
    db.client.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
    db.contact.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
    db.proposal.findMany({
      where: { tenantId },
      orderBy: { updatedAt: "desc" },
    }),
    db.contract.findMany({ where: { tenantId }, orderBy: { endAt: "asc" } }),
    db.template.findMany({
      where: { tenantId },
      orderBy: { createdAt: "asc" },
    }),
    a.role === "OWNER"
      ? db.user.findMany({
          where: { tenantId },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            active: true,
          },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
    a.role === "OWNER"
      ? db.audit.findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
          take: 100,
        })
      : Promise.resolve([]),
    db.user.findMany({
      where: { tenantId, active: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    db.automationRule.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
    }),
    db.automationRun.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 150,
    }),
    db.appointment.findMany({ where: { tenantId }, orderBy: { dueAt: "asc" } }),
    db.proposalRevision.findMany({
      where: { tenantId },
      select: {
        id: true,
        proposalId: true,
        actorId: true,
        snapshot: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    db.attachment.findMany({
      where: { tenantId },
      select: {
        id: true,
        clientId: true,
        name: true,
        mimeType: true,
        size: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    db.plan.findMany({
      where: { active: true, code: { not: null } },
      select: {
        id: true,
        name: true,
        code: true,
        monthlyCents: true,
        annualCents: true,
      },
      orderBy: { monthlyCents: "asc" },
    }),
    db.proposalModel.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
    }),
  ]);
  const stripeReady = !!(
    process.env.STRIPE_SECRET_KEY &&
    process.env.STRIPE_WEBHOOK_SECRET &&
    (!/^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY) ||
      process.env.STRIPE_ENABLE_LIVE === "true") &&
    !a.demo
  );
  const { stripeCustomer, stripeSubscription, ...safeTenant } = tenant;
  return {
    tenant: safeTenant,
    clients,
    contacts,
    proposals,
    contracts,
    templates,
    team,
    audit,
    members,
    rules,
    runs,
    appointments,
    revisions,
    attachments,
    plans,
    proposalModels,
    checkoutEnabled:
      stripeReady &&
      !!tenant.plan?.stripePriceId &&
      !stripeSubscription &&
      tenant.billing !== "ACTIVE",
    annualCheckoutEnabled:
      stripeReady &&
      !!tenant.plan?.stripeAnnualPriceId &&
      !!tenant.plan?.annualCents &&
      !stripeSubscription &&
      tenant.billing !== "ACTIVE",
    portalEnabled: stripeReady && !!stripeCustomer,
    aiEnabled:
      process.env.RETOMIO_AI_ENABLED === "true" &&
      !!process.env.OPENAI_API_KEY &&
      !!process.env.RETOMIO_AI_MODEL &&
      !a.demo,
  };
}
export async function adminWorkspace(a: Actor) {
  onlyAdmin(a);
  const [tenants, plans, leads, audit] = await Promise.all([
    db.tenant.findMany({
      where: { demo: false },
      select: {
        id: true,
        name: true,
        sector: true,
        active: true,
        billing: true,
        planId: true,
        createdAt: true,
        _count: { select: { users: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    db.plan.findMany({ orderBy: { createdAt: "asc" } }),
    db.demoRequest.findMany({ orderBy: { createdAt: "desc" } }),
    db.audit.findMany({
      where: { tenantId: null },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);
  return { tenants, plans, leads, audit };
}
export type Workspace = Awaited<ReturnType<typeof workspace>>;
export type AdminWorkspace = Awaited<ReturnType<typeof adminWorkspace>>;
export type Json<T> = T extends Date
  ? string
  : T extends object
    ? { [K in keyof T]: Json<T[K]> }
    : T;
