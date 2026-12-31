import EmbeddedPostgres from "embedded-postgres";
import { mkdtempSync, rmSync, mkdirSync, cpSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
const dir = mkdtempSync(path.join(tmpdir(), "cz-pg-"));
const port = Number(process.env.TEST_DB_PORT || 55433);
const pg = new EmbeddedPostgres({
  databaseDir: path.join(dir, "db"),
  port,
  user: "cztest",
  password: "cztestlocal",
  persistent: false,
  autoRehydrateSymlinks: true,
  initdbFlags: ["--encoding=UTF8"],
  postgresFlags: ["-h", "127.0.0.1", "-c", "unix_socket_directories="],
  onLog: () => {},
  onError: console.error,
});
async function main() {
  const watchdog = setTimeout(() => {
    console.error("PostgreSQL de teste não iniciou em 60 segundos.");
    process.exit(1);
  }, 60000);
  await pg.initialise();
  await pg.start();
  clearTimeout(watchdog);
  await pg.createDatabase("cztest");
  const env = {
    ...process.env,
    DATABASE_URL:
      "postgresql://cztest:cztestlocal@127.0.0.1:" +
      port +
      "/cztest?schema=public",
    APP_URL: "http://localhost:3000",
    NETLIFY_DB_URL: "",
    STRIPE_ENABLE_LIVE: "false",
    STRIPE_SECRET_KEY: "",
    STRIPE_WEBHOOK_SECRET: "",
    RETOMIO_EMAIL_ENABLED: "false",
    RETOMIO_AUTOMATION_SCHEDULE_ENABLED: "false",
    ADMIN_EMAIL: "admin@test.invalid",
    ADMIN_PASSWORD: "Admin-Test-123456",
  };
  const cmd = process.platform === "win32" ? "npm.cmd" : "npm";
  // Apply the exact two pre-Retomio migrations first, seed a legacy fixture,
  // then validate that applying every additive upgrade preserves it.
  const legacy = path.join(dir, "legacy-schema");
  mkdirSync(path.join(legacy, "migrations"), { recursive: true });
  copyFileSync("prisma/schema.prisma", path.join(legacy, "schema.prisma"));
  copyFileSync(
    "prisma/migrations/migration_lock.toml",
    path.join(legacy, "migrations", "migration_lock.toml"),
  );
  for (const migration of [
    "20261229140000_init",
    "20261229143000_checkout_guard",
  ])
    cpSync(
      path.join("prisma/migrations", migration),
      path.join(legacy, "migrations", migration),
      { recursive: true },
    );
  const checked = (args: string[]) => {
    const result = spawnSync(cmd, args, {
      env,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (result.status !== 0) throw new Error("Falhou: " + args.join(" "));
  };
  checked([
    "exec",
    "--",
    "prisma",
    "migrate",
    "deploy",
    "--schema",
    path.join(legacy, "schema.prisma"),
  ]);
  checked(["run", "db:test:legacy", "--", "--before"]);
  for (const args of [
    ["run", "db:migrate"],
    ["run", "db:test:legacy"],
    ["run", "db:seed:test"],
    ["test"],
    ...(process.argv.includes("--http") ? [["run", "test:http"]] : []),
    ...(process.argv.includes("--e2e") ? [["run", "test:e2e"]] : []),
  ]) {
    const result = spawnSync(cmd, args, {
      env,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (result.status !== 0) throw new Error("Falhou: " + args.join(" "));
  }
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pg.stop().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  });
