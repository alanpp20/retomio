import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = process.env.APP_URL ?? "http://localhost:3000";
type ResponseBody = { ok: boolean; error?: string; data?: unknown };
class BrowserSession {
  cookie = "";
  async post(action: string, data?: unknown, origin = base) {
    const res = await fetch(base + "/api/commands", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin,
        ...(this.cookie ? { cookie: this.cookie } : {}),
      },
      body: JSON.stringify({ action, data }),
    });
    const cookie = res.headers.get("set-cookie");
    if (cookie) this.cookie = cookie.split(";")[0];
    return {
      status: res.status,
      body: (await res.json()) as ResponseBody,
      cookie,
    };
  }
}
test("API real: cadastro, sessão HttpOnly, isolamento, CRM, exportação, exclusão e admin", async () => {
  const a = new BrowserSession(),
    b = new BrowserSession(),
    staff = new BrowserSession(),
    anon = new BrowserSession(),
    admin = new BrowserSession();
  assert.equal((await anon.post("workspace")).status, 401);
  assert.equal(
    (await anon.post("demo.start", undefined, "https://evil.invalid")).status,
    403,
  );
  const key = randomUUID();
  for (const [client, name] of [
    [a, "A"],
    [b, "B"],
  ] as const) {
    const r = await client.post("auth.signup", {
      company: "HTTP " + name + key,
      sector: "Facilities",
      name: "Gestor " + name,
      email: key + name + "@test.invalid",
      password: "Teste-HTTP-123456",
    });
    assert.equal(r.status, 201, r.body.error);
    assert.match(r.cookie ?? "", /HttpOnly/i);
    assert.match(r.cookie ?? "", /SameSite=Lax/i);
  }
  const created = await a.post("client.save", { name: "Cliente HTTP" });
  assert.equal(created.status, 200, created.body.error);
  const id = (created.body.data as { id: string }).id;
  const cross = await b.post("client.save", { id, name: "Violação" });
  assert.equal(cross.status, 404);
  const p = await a.post("proposal.save", {
    clientId: id,
    title: "Proposta HTTP",
    valueCents: 250000,
    stage: "SENT",
  });
  assert.equal(p.status, 200, p.body.error);
  const pid = (p.body.data as { id: string }).id;
  assert.equal(
    (await b.post("proposal.stage", { id: pid, stage: "WON" })).status,
    404,
  );
  assert.equal(
    (await a.post("proposal.stage", { id: pid, stage: "WON" })).status,
    200,
  );
  const w = await a.post("workspace");
  assert.equal(w.status, 200);
  assert.equal(
    (w.body.data as { proposals: { stage: string }[] }).proposals[0].stage,
    "WON",
  );
  assert.equal(
    (
      await a.post("team.add", {
        name: "Equipe HTTP",
        email: key + "staff@test.invalid",
        password: "Equipe-HTTP-123456",
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await staff.post("auth.login", {
        email: key + "staff@test.invalid",
        password: "Equipe-HTTP-123456",
      })
    ).status,
    200,
  );
  assert.equal((await staff.post("tenant.export")).status, 403);
  const exp = await a.post("tenant.export");
  assert.equal(exp.status, 200);
  assert.equal((exp.body.data as { clients: unknown[] }).clients.length, 1);
  assert.ok(!JSON.stringify(exp.body).includes("passwordHash"));
  assert.equal(
    (
      await anon.post("demo.request", {
        name: "Lead HTTP",
        company: "Empresa HTTP lead",
        email: key + "lead@test.invalid",
        phone: "",
        sector: "Facilities",
        consent: true,
      })
    ).status,
    201,
  );
  const ar = await admin.post("auth.login", {
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  });
  assert.equal(ar.status, 200, ar.body.error);
  const aw = await admin.post("workspace");
  assert.equal(aw.status, 200);
  const ad = aw.body.data as {
    tenants: { name: string; id: string }[];
    leads: { email: string; id: string }[];
    plans: { id: string }[];
  };
  assert.ok(ad.tenants.some((t) => t.name === "HTTP A" + key));
  assert.ok(ad.leads.some((l) => l.email === key + "lead@test.invalid"));
  assert.equal(
    (
      await admin.post("admin.tenant", {
        id: ad.tenants.find((t) => t.name === "HTTP B" + key)!.id,
        planId: ad.plans[0].id,
        billing: "ACTIVE",
        active: true,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await admin.post("admin.lead.delete", {
        id: ad.leads.find((l) => l.email === key + "lead@test.invalid")!.id,
      })
    ).status,
    200,
  );
  assert.equal(
    (await a.post("tenant.delete", { confirmation: "EXCLUIR" })).status,
    200,
  );
  assert.equal((await staff.post("workspace")).status, 401);
  assert.equal(
    (await b.post("tenant.delete", { confirmation: "EXCLUIR" })).status,
    200,
  );
  assert.equal((await admin.post("auth.logout")).status, 200);
  assert.equal((await admin.post("workspace")).status, 401);
});
test("demo isolada e rota renderizada via Next de produção", async () => {
  const a = new BrowserSession(),
    b = new BrowserSession();
  for (const s of [a, b])
    assert.equal((await s.post("demo.start")).status, 201);
  const aw = await a.post("workspace"),
    bw = await b.post("workspace");
  const ad = aw.body.data as {
    tenant: { id: string; demo: boolean };
    proposals: { id: string }[];
  };
  const bd = bw.body.data as typeof ad;
  assert.equal(ad.tenant.demo, true);
  assert.notEqual(ad.tenant.id, bd.tenant.id);
  assert.equal(
    (await b.post("proposal.stage", { id: ad.proposals[0].id, stage: "WON" }))
      .status,
    404,
  );
  const res = await fetch(base + "/app", { headers: { cookie: a.cookie } });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Olá, Marina/);
  assert.match(html, /Modo demonstração/);
  assert.match(html, /Receita potencial/);
  const landing = await fetch(base);
  assert.equal(landing.status, 200);
  assert.match(await landing.text(), /Sua empresa já conquistou/);
});
