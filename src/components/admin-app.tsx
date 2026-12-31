"use client";
import { AccountSecurity } from "./account-security";
import { useState } from "react";
import {
  Building2,
  Wallet,
  ClipboardList,
  ShieldCheck,
  Settings,
} from "lucide-react";
import type { Actor } from "@/lib/auth";
import type { Json, AdminWorkspace } from "@/lib/workspace";
import { api } from "@/lib/client-api";
import { money, dateLabel, BILLING_NAMES } from "@/lib/domain";
import {
  Shell,
  Header,
  Table,
  Empty,
  SearchField,
  Modal,
  DataForm,
  Add,
  RowActions,
  type Field,
} from "./ui";
type W = Json<AdminWorkspace>;
export function AdminApp({ actor, initial }: { actor: Actor; initial: W }) {
  const [w, setW] = useState(initial),
    [active, setActive] = useState("companies"),
    [query, setQuery] = useState(""),
    [notice, setNotice] = useState(""),
    [dialog, setDialog] = useState<{
      title: string;
      action: string;
      fields: Field[];
      data?: Record<string, unknown>;
    } | null>(null);
  const nav = [
    { key: "companies", label: "Empresas", icon: Building2 },
    { key: "plans", label: "Planos e preços", icon: Wallet },
    {
      key: "leads",
      label: "Solicitações de demo",
      icon: ClipboardList,
      count: w.leads.filter((l) => l.status === "NOVO").length,
    },
    { key: "audit", label: "Auditoria", icon: ShieldCheck },
    { key: "settings", label: "Minha conta", icon: Settings },
  ];
  const open = (
    title: string,
    action: string,
    fields: Field[],
    data?: Record<string, unknown>,
  ) => setDialog({ title, action, fields, data });
  const match = (v: string) => v.toLowerCase().includes(query.toLowerCase());
  const plan = (p?: W["plans"][number]) =>
    open(
      p ? "Editar plano" : "Novo plano",
      "admin.plan",
      [
        { name: "name", label: "Nome", value: p?.name, required: true },
        {
          name: "setupCents",
          label: "Implantação (R$)",
          type: "money",
          value: p ? p.setupCents / 100 : 0,
          required: true,
        },
        {
          name: "monthlyCents",
          label: "Mensalidade (R$)",
          type: "money",
          value: p ? p.monthlyCents / 100 : 149,
          required: true,
        },
        {
          name: "annualCents",
          label: "Anuidade (R$, opcional)",
          type: "money",
          value: p?.annualCents != null ? p.annualCents / 100 : undefined,
        },
        {
          name: "stripePriceId",
          label: "ID do preço mensal Stripe (opcional)",
          value: p?.stripePriceId ?? "",
          hint: "price_... · preço recorrente mensal em BRL",
        },
        {
          name: "stripeAnnualPriceId",
          label: "ID de preço anual Stripe (opcional)",
          value: p?.stripeAnnualPriceId ?? "",
          hint: "price_... · recorrente anual em BRL",
        },
        {
          name: "stripeSetupId",
          label: "ID do preço de implantação Stripe (opcional)",
          value: p?.stripeSetupId ?? "",
          hint: "price_... · preço único em BRL",
        },
        {
          name: "active",
          label: "Plano disponível",
          type: "checkbox",
          value: p?.active ?? true,
        },
      ],
      p ? { id: p.id } : undefined,
    );
  return (
    <Shell
      actor={actor}
      company="Retomio"
      active={active}
      setActive={(s) => {
        setActive(s);
        setQuery("");
        setNotice("");
      }}
      nav={nav}
    >
      {notice && (
        <div role="status" className="notice success">
          {notice}
          <button aria-label="Dispensar" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}
      {active === "companies" && (
        <>
          <Header
            kicker="PLATAFORMA"
            title="Empresas"
            description="Gerencie acesso, plano e situação de cobrança manual."
          />
          <div className="metric-grid">
            <article className="metric">
              <span>Empresas cadastradas</span>
              <strong>{w.tenants.length}</strong>
              <small>Contas reais</small>
            </article>
            <article className="metric">
              <span>Empresas ativas</span>
              <strong>{w.tenants.filter((t) => t.active).length}</strong>
              <small>Acesso habilitado</small>
            </article>
            <article className="metric">
              <span>Assinaturas em dia</span>
              <strong>
                {w.tenants.filter((t) => t.billing === "ACTIVE").length}
              </strong>
              <small>Registro comercial</small>
            </article>
            <article className="metric">
              <span>Receita mensal contratada</span>
              <strong>
                {money(
                  w.tenants
                    .filter((t) => t.billing === "ACTIVE" && t.active)
                    .reduce(
                      (s, t) =>
                        s +
                        (w.plans.find((p) => p.id === t.planId)?.monthlyCents ??
                          0),
                      0,
                    ),
                )}
              </strong>
              <small>Estimativa pelo plano · não conciliação</small>
            </article>
          </div>
          <section className="panel">
            <div className="toolbar">
              <h2>Base de empresas</h2>
              <SearchField value={query} onChange={setQuery} />
            </div>
            {w.tenants.filter((t) => match(t.name)).length ? (
              <Table
                headers={[
                  "Empresa",
                  "Plano",
                  "Cobrança",
                  "Acesso",
                  "Equipe",
                  "Ação",
                ]}
              >
                {w.tenants
                  .filter((t) => match(t.name))
                  .map((t) => (
                    <tr key={t.id}>
                      <td>
                        <strong>{t.name}</strong>
                        <small>
                          {t.sector} · {dateLabel(t.createdAt)}
                        </small>
                      </td>
                      <td>
                        {w.plans.find((p) => p.id === t.planId)?.name ??
                          "Sem plano"}
                      </td>
                      <td>{BILLING_NAMES[t.billing]}</td>
                      <td>{t.active ? "Ativo" : "Suspenso"}</td>
                      <td>{t._count.users}</td>
                      <td>
                        <button
                          className="btn btn-outline btn-small"
                          onClick={() =>
                            open(
                              "Configurar empresa",
                              "admin.tenant",
                              [
                                {
                                  name: "planId",
                                  label: "Plano",
                                  options: [
                                    { value: "", label: "Sem plano" },
                                    ...w.plans.map((p) => ({
                                      value: p.id,
                                      label: p.name,
                                    })),
                                  ],
                                  value: t.planId ?? "",
                                },
                                {
                                  name: "billing",
                                  label: "Situação da cobrança",
                                  options: Object.entries(BILLING_NAMES).map(
                                    ([value, label]) => ({ value, label }),
                                  ),
                                  value: t.billing,
                                  required: true,
                                },
                                {
                                  name: "active",
                                  type: "checkbox",
                                  label: "Permitir acesso à empresa",
                                  value: t.active,
                                },
                              ],
                              { id: t.id },
                            )
                          }
                        >
                          Gerenciar
                        </button>
                      </td>
                    </tr>
                  ))}
              </Table>
            ) : (
              <Empty text="Nenhuma empresa cadastrada." />
            )}
          </section>
        </>
      )}
      {active === "plans" && (
        <>
          <Header
            kicker="MODELO COMERCIAL"
            title="Planos e preços"
            description="Configure implantação, mensalidade e IDs de preço do Stripe."
            actions={<Add label="Novo plano" onClick={() => plan()} />}
          />
          <section className="panel">
            {w.plans.length ? (
              <Table
                headers={[
                  "Plano",
                  "Implantação",
                  "Mensalidade",
                  "Stripe",
                  "Disponível",
                  "Ação",
                ]}
              >
                {w.plans.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.name}</strong>
                    </td>
                    <td>{money(p.setupCents)}</td>
                    <td>{money(p.monthlyCents)}</td>
                    <td>{p.stripePriceId ? "Preço informado" : "Manual"}</td>
                    <td>{p.active ? "Sim" : "Não"}</td>
                    <td>
                      <RowActions edit={() => plan(p)} />
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty text="Cadastre o primeiro plano." />
            )}
          </section>
        </>
      )}
      {active === "leads" && (
        <>
          <Header
            kicker="COMERCIAL"
            title="Solicitações de demonstração"
            description="Contate as pessoas que autorizaram um retorno comercial."
          />
          <section className="panel">
            <div className="toolbar">
              <SearchField value={query} onChange={setQuery} />
            </div>
            {w.leads.filter((l) =>
              match(l.name + " " + l.company + " " + l.email),
            ).length ? (
              <Table
                headers={[
                  "Solicitante",
                  "Empresa",
                  "Contato",
                  "Status",
                  "Ações",
                ]}
              >
                {w.leads
                  .filter((l) =>
                    match(l.name + " " + l.company + " " + l.email),
                  )
                  .map((l) => (
                    <tr key={l.id}>
                      <td>
                        <strong>{l.name}</strong>
                        <small>{dateLabel(l.createdAt)}</small>
                      </td>
                      <td>
                        {l.company}
                        <small>{l.sector}</small>
                      </td>
                      <td>
                        {l.email}
                        <small>{l.phone || "—"}</small>
                      </td>
                      <td>{l.status}</td>
                      <td>
                        <RowActions
                          edit={() =>
                            open(
                              "Atualizar status",
                              "admin.lead",
                              [
                                {
                                  name: "status",
                                  label: "Status",
                                  options: [
                                    "NOVO",
                                    "CONTATADO",
                                    "QUALIFICADO",
                                    "ARQUIVADO",
                                  ].map((s) => ({ value: s, label: s })),
                                  value: l.status,
                                },
                              ],
                              { id: l.id },
                            )
                          }
                          remove={() =>
                            open(
                              "Excluir solicitação",
                              "admin.lead.delete",
                              [
                                {
                                  name: "confirm",
                                  label: "Digite EXCLUIR para confirmar.",
                                  required: true,
                                },
                              ],
                              { id: l.id },
                            )
                          }
                        />
                      </td>
                    </tr>
                  ))}
              </Table>
            ) : (
              <Empty text="Nenhuma solicitação registrada." />
            )}
          </section>
        </>
      )}
      {active === "audit" && (
        <>
          <Header
            title="Auditoria administrativa"
            description="Últimas 100 ações executadas no painel administrativo."
          />
          <section className="panel">
            {w.audit.length ? (
              <Table headers={["Data", "Ação", "Registro", "Responsável"]}>
                {w.audit.map((a) => (
                  <tr key={a.id}>
                    <td>{dateLabel(a.createdAt)}</td>
                    <td>{a.action}</td>
                    <td className="wrap-id">{a.target}</td>
                    <td>{a.actorId}</td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty text="Nenhum registro de auditoria." />
            )}
          </section>
        </>
      )}
      {active === "settings" && (
        <>
          <Header title="Minha conta" description={actor.email} />
          <section className="panel panel-padding">
            <h2>Segurança</h2>
            <button
              className="btn btn-outline"
              onClick={() =>
                open("Alterar senha", "team.password", [
                  {
                    name: "current",
                    label: "Senha atual",
                    type: "password",
                    required: true,
                  },
                  {
                    name: "newPassword",
                    label: "Nova senha (12+ caracteres)",
                    type: "password",
                    required: true,
                  },
                ])
              }
            >
              Alterar senha
            </button>
          </section>
        </>
      )}
      {active === "settings" && <AccountSecurity />}
      {dialog && (
        <Modal title={dialog.title} close={() => setDialog(null)}>
          <DataForm
            fields={dialog.fields}
            close={() => setDialog(null)}
            onSubmit={async (data) => {
              if (
                dialog.action === "admin.lead.delete" &&
                data.confirm !== "EXCLUIR"
              )
                throw new Error("Digite EXCLUIR para confirmar.");
              await api(dialog.action, { ...data, ...dialog.data });
              setW(await api<W>("workspace"));
              setDialog(null);
              setNotice("Alterações salvas.");
            }}
          />
        </Modal>
      )}
    </Shell>
  );
}
