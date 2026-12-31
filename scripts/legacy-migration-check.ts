import { PrismaClient } from "@prisma/client";
import assert from "node:assert/strict";
const url = process.env.DATABASE_URL;
if (!url?.includes("@127.0.0.1:") || !url.includes("/cztest"))
  throw new Error("Somente PostgreSQL local isolado.");
const db = new PrismaClient({ datasourceUrl: url });
async function main() {
  if (process.argv.includes("--before")) {
    await db.$executeRaw`INSERT INTO "Plan"("id","name","setupCents","monthlyCents","stripePriceId") VALUES('legacy-plan','Plano Legado Teste',400000,400000,'price_fixture')`;
    await db.$executeRaw`INSERT INTO "Tenant"("id","name","sector","planId","billing","stripeCustomer","stripeSubscription") VALUES('legacy-tenant','Empresa Legada Teste','Facilities','legacy-plan','ACTIVE','cus_fixture','sub_fixture')`;
    await db.$executeRaw`INSERT INTO "User"("id","tenantId","email","name","role","passwordHash") VALUES('legacy-user','legacy-tenant','legacy@test.invalid','Legado','OWNER','fixture_hash')`;
    await db.$executeRaw`INSERT INTO "Session"("id","userId","expiresAt") VALUES('legacy-session','legacy-user',NOW()+INTERVAL '7 days')`;
    await db.$executeRaw`INSERT INTO "Client"("id","tenantId","name") VALUES('legacy-client','legacy-tenant','Cliente Legado')`;
    await db.$executeRaw`INSERT INTO "Proposal"("id","tenantId","clientId","title","valueCents","stage","updatedAt") VALUES('legacy-proposal','legacy-tenant','legacy-client','Proposta Legada',123456,'SENT',NOW())`;
    await db.$executeRaw`INSERT INTO "Contract"("id","tenantId","clientId","title","valueCents","startAt","endAt") VALUES('legacy-contract','legacy-tenant','legacy-client','Contrato Legado',987654,NOW(),NOW()+INTERVAL '1 year')`;
    return;
  }
  const t = await db.tenant.findUniqueOrThrow({
    where: { id: "legacy-tenant" },
    include: {
      plan: true,
      users: true,
      clients: true,
      proposals: true,
      contracts: true,
    },
  });
  assert.equal(t.planId, "legacy-plan");
  assert.equal(t.plan!.monthlyCents, 400000);
  assert.equal(t.plan!.stripePriceId, "price_fixture");
  assert.equal(t.stripeSubscription, "sub_fixture");
  assert.equal(t.stripeCustomer, "cus_fixture");
  assert.equal(t.billing, "ACTIVE");
  assert.equal(t.users[0].passwordHash, "fixture_hash");
  assert.equal(t.users[0].emailVerifiedAt, null);
  assert.equal(
    (await db.session.findUniqueOrThrow({ where: { id: "legacy-session" } }))
      .userId,
    "legacy-user",
  );
  assert.equal(t.clients[0].name, "Cliente Legado");
  assert.equal(t.proposals[0].valueCents, 123456);
  assert.equal(t.contracts[0].valueCents, 987654);
  assert.equal(t.contracts[0].monthlyCents, null);
  assert.equal(await db.plan.count({ where: { code: { not: null } } }), 4);
  await db.tenant.delete({ where: { id: "legacy-tenant" } });
  await db.plan.delete({ where: { id: "legacy-plan" } });
  console.log(
    "PASSOU: migração de base legada preservou usuário, hash, sessão, cliente, proposta, contrato, plano e referências Stripe.",
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
