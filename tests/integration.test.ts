import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { db } from "../src/lib/db";
import { command } from "../src/lib/commands";
import {
  actorFromToken,
  bootstrapAdmin,
  hashPassword,
  verifyPassword,
  digest,
  type Actor,
} from "../src/lib/auth";
import { workspace, adminWorkspace } from "../src/lib/workspace";
import { createDemo } from "../src/lib/demo";
const key = randomUUID();
let a: Actor,
  b: Actor,
  staff: Actor,
  clientA: string,
  clientB: string,
  proposalA: string,
  contractA: string;
const tenantIds: string[] = [];
const is404 = (e: unknown) =>
  typeof e === "object" && e !== null && "status" in e && e.status === 404;
const is403 = (e: unknown) =>
  typeof e === "object" && e !== null && "status" in e && e.status === 403;
before(async () => {
  if (
    !process.env.DATABASE_URL?.includes("cztest") &&
    !process.env.ALLOW_TEST_DATABASE
  )
    throw new Error(
      "Use banco isolado via npm run db:test ou ALLOW_TEST_DATABASE=1 explicitamente.",
    );
  const hash = await hashPassword("Teste-forte-123456");
  for (const [name, role] of [
    ["A", "OWNER"],
    ["B", "OWNER"],
  ] as const) {
    const t = await db.tenant.create({
      data: { name: "TEST " + key + name, sector: "Facilities" },
    });
    tenantIds.push(t.id);
    const u = await db.user.create({
      data: {
        tenantId: t.id,
        name,
        email: key + name + "@test.invalid",
        role,
        passwordHash: hash,
      },
    });
    const actor = {
      id: u.id,
      tenantId: t.id,
      name,
      email: u.email,
      role,
      demo: false,
    };
    if (name === "A") a = actor;
    else b = actor;
  }
  const u = await db.user.create({
    data: {
      tenantId: a.tenantId,
      name: "Equipe",
      email: key + "staff@test.invalid",
      role: "STAFF",
      passwordHash: hash,
    },
  });
  staff = {
    id: u.id,
    tenantId: a.tenantId,
    name: u.name,
    email: u.email,
    role: "STAFF",
    demo: false,
  };
});
after(async () => {
  if (tenantIds.length)
    await db.tenant.deleteMany({ where: { id: { in: tenantIds } } });
  await db.$disconnect();
});
test("senha e sessão: hash, validação, revogação e empresa inativa", async () => {
  const hash = await hashPassword("Minha-senha-1234");
  assert.equal(await verifyPassword("Minha-senha-1234", hash), true);
  assert.equal(await verifyPassword("outra", hash), false);
  const token = randomBytes(32).toString("hex");
  await db.session.create({
    data: {
      id: digest(token),
      userId: a.id,
      expiresAt: new Date(Date.now() + 30000),
    },
  });
  assert.equal((await actorFromToken(token))?.tenantId, a.tenantId);
  await db.tenant.update({
    where: { id: a.tenantId! },
    data: { active: false },
  });
  assert.equal(await actorFromToken(token), null);
  await db.tenant.update({
    where: { id: a.tenantId! },
    data: { active: true },
  });
  await db.session.delete({ where: { id: digest(token) } });
  assert.equal(await actorFromToken(token), null);
});
test("CRM e isolamento BOLA nas leituras e mutações", async () => {
  clientA = (
    (await command(a, "client.save", { name: "Cliente A" })) as { id: string }
  ).id;
  clientB = (
    (await command(b, "client.save", { name: "Cliente B" })) as { id: string }
  ).id;
  proposalA = (
    (await command(a, "proposal.save", {
      clientId: clientA,
      title: "PMOC",
      valueCents: 490000,
      stage: "SENT",
    })) as { id: string }
  ).id;
  await command(a, "contact.save", {
    clientId: clientA,
    name: "Contato",
    email: "test@example.invalid",
    phone: "(21) 99999-9999",
  });
  assert.equal((await workspace(a)).clients.length, 1);
  assert.equal((await workspace(b)).clients[0].id, clientB);
  assert.equal((await workspace(b)).proposals.length, 0);
  await assert.rejects(
    command(b, "client.save", { id: clientA, name: "Invasão" }),
    is404,
  );
  await assert.rejects(command(b, "client.delete", { id: clientA }), is404);
  await assert.rejects(
    command(b, "proposal.stage", { id: proposalA, stage: "WON" }),
    is404,
  );
  await assert.rejects(
    command(b, "proposal.followup", { id: proposalA }),
    is404,
  );
  await assert.rejects(command(b, "proposal.delete", { id: proposalA }), is404);
  await assert.rejects(
    command(b, "proposal.save", {
      clientId: clientA,
      title: "Cruzada",
      valueCents: 100,
      stage: "NEW",
    }),
    is404,
  );
  await assert.rejects(
    command(b, "contact.save", { clientId: clientA, name: "Cruzado" }),
    is404,
  );
  await assert.rejects(
    db.proposal.create({
      data: {
        tenantId: b.tenantId!,
        clientId: clientA,
        title: "FK cruzada",
        valueCents: 100,
      },
    }),
  );
});
test("movimentação de etapa e contato persistem; staff não acessa administração", async () => {
  await command(staff, "proposal.stage", { id: proposalA, stage: "WON" });
  let p = (await workspace(a)).proposals.find((x) => x.id === proposalA)!;
  assert.equal(p.stage, "WON");
  assert.ok(p.closedAt);
  await command(staff, "proposal.stage", {
    id: proposalA,
    stage: "NEGOTIATION",
  });
  await command(a, "proposal.followup", { id: proposalA });
  p = (await workspace(a)).proposals.find((x) => x.id === proposalA)!;
  assert.equal(p.closedAt, null);
  assert.ok(Date.now() - +p.lastContactAt < 3000);
  await assert.rejects(
    command(staff, "team.add", {
      name: "Outra",
      email: "staff2@test.invalid",
      password: "senha-123456",
    }),
    is403,
  );
  await assert.rejects(
    command(staff, "tenant.delete", { confirmation: "EXCLUIR" }),
    is403,
  );
  await assert.rejects(adminWorkspace(staff), is403);
  assert.equal((await workspace(staff)).team.length, 0);
});
test("renovação mantém histórico e nega cruzamento", async () => {
  contractA = (
    (await command(a, "contract.save", {
      clientId: clientA,
      title: "Contrato",
      valueCents: 10000,
      startAt: "2026-01-01",
      endAt: "2027-01-01",
      status: "ACTIVE",
    })) as { id: string }
  ).id;
  await assert.rejects(
    command(b, "contract.renew", {
      id: contractA,
      endAt: "2028-01-01",
      valueCents: 12000,
    }),
    is404,
  );
  await command(a, "contract.renew", {
    id: contractA,
    endAt: "2028-01-01",
    valueCents: 12000,
  });
  const cs = (await workspace(a)).contracts;
  assert.equal(cs.length, 2);
  assert.equal(cs.find((c) => c.id === contractA)?.status, "RENEWED");
  assert.equal(cs.find((c) => c.status === "ACTIVE")?.valueCents, 12000);
});
test("importação CSV é transacional e isolada", async () => {
  await command(a, "import.csv", {
    kind: "clients",
    csv: "nome,bairro,segmento\nCliente CSV,Centro,Facilities",
  });
  await command(a, "import.csv", {
    kind: "proposals",
    csv: "cliente,titulo,valor,etapa\nCliente CSV,Retrofit,5000.25,Enviada",
  });
  assert.equal(
    (await workspace(a)).proposals.find((p) => p.title === "Retrofit")
      ?.valueCents,
    500025,
  );
  await assert.rejects(
    command(b, "import.csv", {
      kind: "proposals",
      csv: "cliente,titulo,valor,etapa\nCliente CSV,Sem acesso,100,Enviada",
    }),
  );
  const before = (await workspace(a)).clients.length;
  await assert.rejects(
    command(a, "import.csv", {
      kind: "clients",
      csv: "nome,bairro\nTransação,Centro\n,Centro",
    }),
  );
  assert.equal((await workspace(a)).clients.length, before);
});
test("sessão de demonstração nasce isolada e com dados fictícios", async () => {
  const uid = await createDemo(),
    u = await db.user.findUniqueOrThrow({ where: { id: uid } });
  tenantIds.push(u.tenantId!);
  assert.notEqual(u.tenantId, a.tenantId);
  const w = await workspace({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    tenantId: u.tenantId,
    demo: true,
  });
  assert.equal(w.tenant.demo, true);
  assert.ok(w.proposals.length >= 8);
  assert.equal(
    w.contacts.every((c) => !c.phone),
    true,
  );
});

// Dedicated test DB only: verify that provisioning works exactly once.
test("bootstrap administrativo exige hash válido e é único", async () => {
  const existing = await db.user.findMany({ where: { role: "ADMIN" } });
  const email = key + "bootstrap@test.invalid";
  const password = "Bootstrap-Test-123456";
  const previousEmail = process.env.ADMIN_BOOTSTRAP_EMAIL;
  const previousHash = process.env.ADMIN_BOOTSTRAP_PASSWORD_HASH;
  process.env.ADMIN_BOOTSTRAP_EMAIL = email;
  process.env.ADMIN_BOOTSTRAP_PASSWORD_HASH = await hashPassword(password);
  try {
    assert.equal(await bootstrapAdmin(email, "wrong"), false);
    if (existing.length)
      assert.equal(await bootstrapAdmin(email, password), false);
    await db.user.deleteMany({ where: { role: "ADMIN" } });
    const results = await Promise.all([
      bootstrapAdmin(email, password),
      bootstrapAdmin(email, password),
    ]);
    assert.equal(results.filter(Boolean).length, 1);
    const saved = await db.user.findUniqueOrThrow({ where: { email } });
    assert.equal(saved.role, "ADMIN");
    assert.equal(saved.tenantId, null);
    assert.ok(await verifyPassword(password, saved.passwordHash));
    assert.equal(await bootstrapAdmin(email, password), false);
    await db.audit.deleteMany({ where: { actorId: saved.id } });
  } finally {
    await db.user.deleteMany({ where: { email } });
    if (existing.length) await db.user.createMany({ data: existing });
    if (previousEmail === undefined) delete process.env.ADMIN_BOOTSTRAP_EMAIL;
    else process.env.ADMIN_BOOTSTRAP_EMAIL = previousEmail;
    if (previousHash === undefined)
      delete process.env.ADMIN_BOOTSTRAP_PASSWORD_HASH;
    else process.env.ADMIN_BOOTSTRAP_PASSWORD_HASH = previousHash;
  }
});

test("Retomio: responsáveis, recuperação rastreável, anexos e fila idempotente", async () => {
  const client = (await command(a, "client.save", {
    name: "Retomio Teste",
    tags: "prioridade",
  })) as { id: string };
  const p = (await command(a, "proposal.save", {
    clientId: client.id,
    title: "Recuperar",
    valueCents: 120000,
    stage: "SENT",
    assignedToId: staff.id,
  })) as { id: string };
  await assert.rejects(
    command(a, "proposal.save", {
      clientId: client.id,
      title: "Responsável externo",
      valueCents: 100,
      stage: "NEW",
      assignedToId: b.id,
    }),
    is404,
  );
  await db.proposal.update({
    where: { id: p.id },
    data: { lastContactAt: new Date(Date.now() - 10 * 86400000) },
  });
  const rule = (await command(a, "automation.save", {
    name: "Sem resposta",
    trigger: "STALE",
    days: 3,
    enabled: true,
    minValueCents: 0,
    businessHours: false,
    action: "REVIEW",
    requiresConsent: true,
  })) as { id: string };
  await command(a, "automation.run", {});
  assert.equal(
    await db.automationRun.count({
      where: { tenantId: a.tenantId!, ruleId: rule.id },
    }),
    0,
  );
  await command(a, "contact.save", {
    clientId: client.id,
    name: "Contato",
    email: "consent@test.invalid",
    consent: true,
  });
  await command(a, "automation.run", {});
  const rows = await db.automationRun.findMany({
    where: { tenantId: a.tenantId!, ruleId: rule.id, targetId: p.id },
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "PENDING");
  await command(a, "automation.run", {});
  assert.equal(
    await db.automationRun.count({
      where: { tenantId: a.tenantId!, ruleId: rule.id, targetId: p.id },
    }),
    1,
  );
  await assert.rejects(
    command(b, "automation.resolve", { id: rows[0].id, status: "DONE" }),
    is404,
  );
  await assert.rejects(
    command(staff, "automation.save", { name: "Bloqueado" }),
    is403,
  );
  await command(a, "automation.resolve", { id: rows[0].id, status: "READY" });
  await command(a, "automation.resolve", { id: rows[0].id, status: "DONE" });
  await command(a, "proposal.followup", { id: p.id });
  await command(a, "proposal.stage", { id: p.id, stage: "WON" });
  assert.ok(
    (await db.proposal.findUniqueOrThrow({ where: { id: p.id } })).recoveredAt,
  );
  const attachment = (await command(a, "attachment.add", {
    clientId: client.id,
    name: "teste.pdf",
    mimeType: "application/pdf",
    base64: Buffer.from("%PDF-1.7\nfixture").toString("base64"),
  })) as { id: string };
  await assert.rejects(
    command(b, "attachment.get", { id: attachment.id }),
    is404,
  );
  assert.equal(
    (
      (await command(a, "attachment.get", { id: attachment.id })) as {
        name: string;
      }
    ).name,
    "teste.pdf",
  );
  await command(a, "attachment.delete", { id: attachment.id });
  assert.ok(
    (await db.proposalRevision.count({
      where: { tenantId: a.tenantId!, proposalId: p.id },
    })) > 0,
  );
});

import {
  consumeAuthToken,
  issueAuthToken,
  encryptSecret,
  decryptSecret,
  newTotp,
  totpFor,
  consumeSecondFactor,
  sendAccountLink,
} from "../src/lib/account-security";
test("segurança: links de uso único, senha redefinida, sessões revogadas e TOTP antirreplay", async () => {
  const previous = process.env.RETOMIO_TOTP_KEY;
  process.env.RETOMIO_TOTP_KEY = randomBytes(32).toString("hex");
  try {
    const setup = newTotp(a.email);
    const cipher = encryptSecret(setup.secret);
    assert.notEqual(cipher, setup.secret);
    assert.equal(decryptSecret(cipher), setup.secret);
    const recovery = randomBytes(8).toString("hex");
    const u = await db.user.update({
      where: { id: a.id },
      data: { twoFactorSecret: cipher, recoveryHashes: [digest(recovery)] },
    });
    const code = totpFor(setup.secret, a.email).generate();
    assert.equal(await consumeSecondFactor(u, code), true);
    assert.equal(await consumeSecondFactor(u, code), false);
    assert.equal(await consumeSecondFactor(u, recovery), true);
    assert.equal(await consumeSecondFactor(u, recovery), false);
    const verify = await issueAuthToken(a.id, "VERIFY");
    await consumeAuthToken(verify, "VERIFY");
    assert.ok(
      (await db.user.findUniqueOrThrow({ where: { id: a.id } }))
        .emailVerifiedAt,
    );
    await assert.rejects(consumeAuthToken(verify, "VERIFY"));
    const reset = await issueAuthToken(a.id, "RESET");
    const expired = await issueAuthToken(a.id, "RESET");
    await db.authToken.update({
      where: { hash: digest(expired) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await assert.rejects(
      consumeAuthToken(expired, "RESET", "Senha-Teste-Nova-1234"),
    );
    await db.session.create({
      data: {
        id: digest(randomBytes(32).toString("hex")),
        userId: a.id,
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    await consumeAuthToken(reset, "RESET", "Senha-Teste-Nova-1234");
    await assert.rejects(
      consumeAuthToken(reset, "RESET", "Senha-Teste-Nova-1234"),
    );
    const user = await db.user.findUniqueOrThrow({ where: { id: a.id } });
    assert.ok(await verifyPassword("Senha-Teste-Nova-1234", user.passwordHash));
    assert.equal(user.twoFactorSecret, cipher);
    assert.equal(await db.session.count({ where: { userId: a.id } }), 0);
  } finally {
    if (previous === undefined) delete process.env.RETOMIO_TOTP_KEY;
    else process.env.RETOMIO_TOTP_KEY = previous;
  }
});
test("adaptador Resend usa configuração explícita e não envia mensagens reais no teste", async () => {
  const vars = [
    "RETOMIO_EMAIL_ENABLED",
    "RESEND_API_KEY",
    "RETOMIO_EMAIL_FROM",
    "APP_URL",
  ] as const;
  const previous = vars.map((x) => process.env[x]);
  Object.assign(process.env, {
    RETOMIO_EMAIL_ENABLED: "true",
    RESEND_API_KEY: "test-placeholder",
    RETOMIO_EMAIL_FROM: "Teste <test@example.invalid>",
    APP_URL: "https://example.invalid",
  });
  try {
    let calls = 0;
    await sendAccountLink(
      { id: b.id, email: b.email },
      "VERIFY",
      async (input, req) => {
        calls++;
        assert.equal(input, "https://api.resend.com/emails");
        const payload = JSON.parse(String(req?.body));
        assert.deepEqual(payload.to, [b.email]);
        assert.match(
          payload.text,
          /https:\/\/example.invalid\/conta#verify=[a-f0-9]{64}/,
        );
        return Response.json({ id: "test-transport" });
      },
    );
    assert.equal(calls, 1);
  } finally {
    vars.forEach((x, i) => {
      if (previous[i] === undefined) delete process.env[x];
      else process.env[x] = previous[i];
    });
  }
});

test("selecionar plano sem pagamento não desbloqueia automações após a avaliação", async () => {
  const plan = await db.plan.findUniqueOrThrow({ where: { code: "business" } });
  await db.tenant.update({
    where: { id: b.tenantId! },
    data: {
      planId: plan.id,
      billing: "TRIAL",
      trialEndsAt: new Date(Date.now() - 1000),
    },
  });
  await assert.rejects(command(b, "automation.run", {}), is403);
  await db.tenant.update({
    where: { id: b.tenantId! },
    data: { planId: null, trialEndsAt: null },
  });
});

import { commercialAI, sendWhatsAppTemplate } from "../src/lib/integrations";
test("APIs opcionais: validação e requisições oficiais via transporte de teste", async () => {
  const config = {
    RETOMIO_AI_ENABLED: "true",
    OPENAI_API_KEY: "fixture",
    RETOMIO_AI_MODEL: "fixture-model",
    RETOMIO_WHATSAPP_ENABLED: "true",
    WHATSAPP_ACCESS_TOKEN: "fixture",
    WHATSAPP_PHONE_NUMBER_ID: "12345",
    WHATSAPP_GRAPH_VERSION: "v99.0",
  };
  const keys = Object.keys(config);
  const previous = keys.map((k) => process.env[k]);
  Object.assign(process.env, config);
  try {
    const summary = await commercialAI(
      "2 ganhos; valor agregado R$ 500",
      async (url, req) => {
        assert.equal(url, "https://api.openai.com/v1/responses");
        const body = JSON.parse(String(req?.body));
        assert.equal(body.store, false);
        assert.equal(body.input, "2 ganhos; valor agregado R$ 500");
        return Response.json({
          output: [
            {
              type: "message",
              content: [
                { type: "output_text", text: "Revisar as prioridades." },
              ],
            },
          ],
        });
      },
    );
    assert.equal(summary, "Revisar as prioridades.");
    const message = {
      to: "5521999999999",
      template: "fixture_template",
      language: "pt_BR",
      approved: true,
      consent: false,
      executionId: "test-only",
    };
    await assert.rejects(
      sendWhatsAppTemplate(message, async () => {
        throw new Error("Não deveria chamar transporte");
      }),
      is403,
    );
    const sent = await sendWhatsAppTemplate(
      { ...message, consent: true },
      async (url, req) => {
        assert.equal(url, "https://graph.facebook.com/v99.0/12345/messages");
        assert.equal(JSON.parse(String(req?.body)).type, "template");
        return Response.json({ messages: [{ id: "fixture-id" }] });
      },
    );
    assert.equal(sent.id, "fixture-id");
  } finally {
    keys.forEach((k, i) => {
      if (previous[i] === undefined) delete process.env[k];
      else process.env[k] = previous[i];
    });
  }
});

test("modelos de proposta são reutilizáveis e isolados", async () => {
  const model = (await command(a, "proposalModel.save", {
    name: "PMOC padrão",
    title: "Proposta PMOC",
    valueCents: 500000,
    notes: "Escopo de teste",
  })) as { id: string };
  assert.equal((await workspace(a)).proposalModels[0].name, "PMOC padrão");
  assert.equal((await workspace(b)).proposalModels.length, 0);
  await assert.rejects(
    command(b, "proposalModel.save", {
      id: model.id,
      name: "Invasão",
      title: "Teste",
      valueCents: 100,
    }),
    is404,
  );
  await assert.rejects(
    command(b, "proposalModel.delete", { id: model.id }),
    is404,
  );
  await command(a, "proposalModel.delete", { id: model.id });
});
