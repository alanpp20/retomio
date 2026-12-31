import { db } from "../src/lib/db";
async function main() {
  const now = new Date();
  await db.authToken.deleteMany({ where: { expiresAt: { lt: now } } });
  await db.session.deleteMany({ where: { expiresAt: { lt: now } } });
  await db.rateLimit.deleteMany({ where: { expiresAt: { lt: now } } });
  await db.tenant.deleteMany({
    where: { demo: true, createdAt: { lt: new Date(Date.now() - 86400000) } },
  });
  console.log(
    "Sessões expiradas, limites vencidos e demonstrações antigas removidos.",
  );
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
