import { spawn, spawnSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
const env = { ...process.env };
if (!env.DATABASE_URL?.includes("cztest"))
  throw new Error(
    "Execute com npm run db:test -- --http usando banco descartável.",
  );
const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3000",
  ],
  { env, stdio: "inherit" },
);
async function main() {
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null)
      throw new Error("Servidor encerrou antes da verificação.");
    try {
      if ((await fetch("http://localhost:3000")).ok) {
        const r = spawnSync(
          process.execPath,
          ["--import", "tsx", "--test", "tests/http.test.ts"],
          { env, stdio: "inherit" },
        );
        if (r.status !== 0) throw new Error("Teste HTTP falhou.");
        return;
      }
    } catch (e) {
      if (e instanceof Error && e.message === "Teste HTTP falhou.") throw e;
    }
    await sleep(500);
  }
  throw new Error("Servidor não ficou acessível.");
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => child.kill());
