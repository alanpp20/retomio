import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";
async function main() {
  await db.plan.upsert({
    where: { name: "Plano Profissional" },
    update: {},
    create: {
      name: "Plano Profissional",
      setupCents: 400000,
      monthlyCents: 400000,
    },
  });
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(),
    password = process.env.ADMIN_PASSWORD;
  if (email || password) {
    if (!email || !password || password.length < 12)
      throw new Error(
        "ADMIN_EMAIL e ADMIN_PASSWORD (12+ caracteres) obrigatórios.",
      );
    const existing = await db.user.findUnique({ where: { email } });
    if (existing && existing.role !== "ADMIN")
      throw new Error("E-mail já utilizado por outra conta.");
    if (!existing)
      await db.user.create({
        data: {
          email,
          passwordHash: await hashPassword(password),
          role: "ADMIN",
          name: "Administrador Retomio",
        },
      });
  }
  console.log("Plano inicial e administrador configurados (quando informado).");
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
