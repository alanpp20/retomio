import { db } from "./db";
import { randomUUID } from "node:crypto";
import { hashPassword } from "./auth";
import type { Stage } from "@prisma/client";
const date = (delta: number) => new Date(Date.now() + delta * 86400000);
export async function createDemo() {
  const passwordHash = await hashPassword(randomUUID());
  return db.$transaction(async (tx) => {
    const t = await tx.tenant.create({
      data: {
        name: "RioClima Serviços (demo)",
        sector: "Climatização",
        demo: true,
      },
    });
    const u = await tx.user.create({
      data: {
        tenantId: t.id,
        name: "Marina Costa",
        email: randomUUID() + "@demo.invalid",
        passwordHash,
        role: "OWNER",
      },
    });
    const businesses = [
      ["Edifício Atlântico", "Centro", "Condomínio comercial", "Paulo"],
      ["Hospital da Baía", "Botafogo", "Saúde", "Renata"],
      [
        "Residencial Pedra Branca",
        "Barra da Tijuca",
        "Condomínio residencial",
        "Marcos",
      ],
      ["Rede Maré Shopping", "Tijuca", "Varejo", "Camila"],
      ["Instituto Guanabara", "Méier", "Educação", "Felipe"],
      ["Porto Business Center", "Santo Cristo", "Escritórios", "Ana"],
      ["Clube Horizonte", "Vila Isabel", "Lazer", "Juliana"],
      ["Condomínio Laranjeiras", "Laranjeiras", "Condomínio", "Rafael"],
    ];
    const clients: { id: string }[] = [];
    for (const [name, district, segment, contact] of businesses) {
      const client = await tx.client.create({
        data: { tenantId: t.id, name, district, segment },
      });
      clients.push(client);
      await tx.contact.create({
        data: {
          tenantId: t.id,
          clientId: client.id,
          name: contact,
          email: "",
          phone: "",
          job: "Responsável pelo contrato",
        },
      });
    }
    const proposals: [number, string, number, Stage, number][] = [
      [0, "Manutenção de ar-condicionado", 2850000, "SENT", -12],
      [1, "PMOC e manutenção preventiva", 4800000, "NEGOTIATION", -9],
      [2, "Retrofit do sistema de climatização", 3650000, "NEW", -2],
      [3, "Manutenção de equipamentos VRF", 1850000, "SENT", -8],
      [4, "Plano de inspeção mensal", 1250000, "NEGOTIATION", -3],
      [5, "Contrato de manutenção anual", 6200000, "WON", -4],
      [6, "Limpeza técnica de dutos", 960000, "WON", -19],
      [7, "Manutenção corretiva", 720000, "LOST", -15],
      [0, "Inspeção técnica de dutos", 840000, "NEW", -1],
      [4, "Revisão de ventilação", 2170000, "SENT", -3],
    ];
    await tx.proposal.createMany({
      data: proposals.map(([i, title, valueCents, stage, d]) => ({
        tenantId: t.id,
        clientId: clients[i].id,
        title,
        valueCents,
        stage,
        lastContactAt: date(d),
        createdAt: date(d - 4),
        closedAt: stage === "WON" || stage === "LOST" ? date(d) : null,
      })),
    });
    await tx.contract.createMany({
      data: [
        [0, "PMOC anual", 1200000, 8],
        [1, "Manutenção hospitalar", 2200000, 18],
        [5, "Inspeção técnica predial", 1560000, 27],
        [6, "Manutenção preventiva", 840000, 58],
      ].map(([i, title, valueCents, d]) => ({
        tenantId: t.id,
        clientId: clients[Number(i)].id,
        title: String(title),
        valueCents: Number(valueCents),
        startAt: date(-330),
        endAt: date(Number(d)),
      })),
    });
    await tx.template.createMany({
      data: [
        {
          tenantId: t.id,
          title: "Retomar proposta",
          body: "Olá, {{contato}}! Tudo bem? Aqui é da {{empresa}}. Gostaria de retomar a proposta {{proposta}} ({{valor}}) para {{cliente}}. Podemos conversar esta semana?",
        },
        {
          tenantId: t.id,
          title: "Renovação de contrato",
          body: "Olá, {{contato}}! O contrato {{proposta}} da {{cliente}} está próximo do vencimento. Podemos alinhar a renovação?",
        },
      ],
    });
    return u.id;
  });
}
