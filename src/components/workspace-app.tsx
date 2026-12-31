"use client";
import { LocalNotifications } from "./local-notifications";
import { AccountSecurity } from "./account-security";
import { useEffect, useState } from "react";
import { CommercialDashboard, IntelligencePanel } from "./insights";
import {
  AutomationPanel,
  AgendaPanel,
  ClientHistory,
  ProposalHistory,
  proposalPdf,
} from "./operations";
import { featureAllowed } from "@/lib/plans";
import {
  LayoutDashboard,
  Users,
  KanbanSquare,
  CalendarDays,
  Bell,
  ChartNoAxesCombined,
  MessageSquareText,
  Settings,
  Upload,
  Download,
  ArrowUpRight,
  ArrowRight,
  Clock,
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
  Workflow,
  CalendarClock,
  FileDown,
  History,
} from "lucide-react";
import type { Actor } from "@/lib/auth";
import type { Json, Workspace } from "@/lib/workspace";
import { api, download, freshNavigate } from "@/lib/client-api";
import {
  STAGES,
  STAGE_NAMES,
  CONTRACT_NAMES,
  BILLING_NAMES,
  ROLE_NAMES,
  SECTORS,
  money,
  dateLabel,
  dayKey,
  daysBetween,
  isOpen,
  isStale,
  isExpiring,
  renderTemplate,
  whatsappLink,
} from "@/lib/domain";
import {
  Shell,
  Header,
  Add,
  Empty,
  SearchField,
  Table,
  Modal,
  DataForm,
  RowActions,
  type Field,
  type NavItem,
} from "./ui";
type W = Json<Workspace>;
type Client = W["clients"][number];
type Proposal = W["proposals"][number];
type Contract = W["contracts"][number];
type Contact = W["contacts"][number];
type Template = W["templates"][number];
type Dialog =
  | {
      title: string;
      fields: Field[];
      action: string;
      fixed?: Record<string, unknown>;
      submit?: string;
    }
  | {
      title: string;
      custom: "follow" | "import" | "client-history" | "proposal-history";
      targetId?: string;
      record?: Proposal | Contract;
      kind?: "clients" | "proposals";
    };
const opts = (o: Record<string, string>) =>
  Object.entries(o).map(([value, label]) => ({ value, label }));
const baseField = (
  name: string,
  label: string,
  value?: string,
  type = "text",
  required = true,
): Field => ({ name, label, value, type, required });
const dateValue = (v?: string | null) => (v ? dayKey(v) : "");
const status = (s: string, label: string) => (
  <span className={"status status-" + s.toLowerCase()}>
    <i />
    {label}
  </span>
);
export function WorkspaceApp({ actor, initial }: { actor: Actor; initial: W }) {
  const [w, setW] = useState(initial),
    [active, setActive] = useState("overview"),
    [query, setQuery] = useState(""),
    [dialog, setDialog] = useState<Dialog | null>(null),
    [notice, setNotice] = useState(""),
    [failure, setFailure] = useState(""),
    [pending, setPending] = useState(false),
    [view, setView] = useState<"board" | "table">("board"),
    [filter, setFilter] = useState("all"),
    [clientFilter, setClientFilter] = useState("all"),
    [tab, setTab] = useState<"clients" | "contacts">("clients");
  const [invoiceList, setInvoiceList] = useState<
    | {
        id: string;
        number: string | null;
        status: string | null;
        amountPaid: number;
        amountDue: number;
        currency: string;
        createdAt: string;
        url: string | null;
      }[]
    | null
  >(null);
  const [globalSearch, setGlobalSearch] = useState(false),
    [searchText, setSearchText] = useState(""),
    [quick, setQuick] = useState(false);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setGlobalSearch((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const trialActive =
    w.tenant.demo ||
    (w.tenant.billing === "TRIAL" &&
      !!w.tenant.trialEndsAt &&
      new Date(w.tenant.trialEndsAt) > new Date());
  const feature = (f: "intelligence" | "automation") =>
    featureAllowed(
      w.tenant.plan?.code,
      f,
      trialActive,
      w.tenant.billing === "ACTIVE",
    );
  const members = w.members.map((m) => ({ value: m.id, label: m.name }));
  const [month, setMonth] = useState(() => {
    const [y, m] = dayKey(new Date()).split("-").map(Number);
    return new Date(y, m - 1, 1, 12);
  });
  const clients = new Map(w.clients.map((c) => [c.id, c]));
  const clientName = (id: string) =>
    clients.get(id)?.name ?? "Cliente removido";
  const clientOptions = w.clients.map((c) => ({ value: c.id, label: c.name }));
  const alerts = w.proposals.filter((p) => isStale(p));
  const expiring = w.contracts.filter((c) => isExpiring(c));
  const nav: NavItem[] = [
    { key: "overview", label: "Visão geral", icon: LayoutDashboard },
    { key: "clients", label: "Clientes e contatos", icon: Users },
    { key: "deals", label: "Negociações", icon: KanbanSquare },
    { key: "alerts", label: "Pendências", icon: Bell, count: alerts.length },
    {
      key: "contracts",
      label: "Contratos e renovações",
      icon: CalendarDays,
      count: expiring.length,
    },
    { key: "reports", label: "Relatórios", icon: ChartNoAxesCombined },
    { key: "intelligence", label: "Intelligence", icon: Sparkles },
    { key: "automations", label: "Automações", icon: Workflow },
    { key: "agenda", label: "Agenda", icon: CalendarClock },
    { key: "templates", label: "Mensagens", icon: MessageSquareText },
    { key: "settings", label: "Configurações", icon: Settings },
  ];
  const open = w.proposals.filter((p) => isOpen(p.stage)),
    won = w.proposals.filter((p) => p.stage === "WON"),
    lost = w.proposals.filter((p) => p.stage === "LOST");
  const sum = (p: { valueCents: number }[]) =>
    p.reduce((s, n) => s + n.valueCents, 0);
  const match = (text: string) =>
    text.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR"));
  const filtered = w.proposals.filter(
    (p) =>
      match(p.title + " " + clientName(p.clientId)) &&
      (filter === "all" || p.stage === filter),
  );
  const contracts = w.contracts.filter(
    (c) =>
      match(c.title + " " + clientName(c.clientId)) &&
      (filter === "all" || c.status === filter),
  );
  const navigate = (s: string) => {
    setActive(s);
    setQuery("");
    setFilter("all");
    setClientFilter("all");
    setFailure("");
    setNotice("");
  };
  async function refresh() {
    setW(await api<W>("workspace"));
  }
  async function mutate(
    action: string,
    data?: unknown,
    msg = "Alterações salvas.",
  ) {
    setPending(true);
    setFailure("");
    setNotice("");
    try {
      const result = await api<{ imported?: number; duplicates?: number }>(
        action,
        data,
      );
      if (action === "tenant.delete") {
        freshNavigate("/");
        return;
      }
      await refresh();
      setNotice(
        result?.imported
          ? result.imported +
              " registros importados · " +
              (result.duplicates ?? 0) +
              " duplicidades atualizadas."
          : msg,
      );
      return result;
    } finally {
      setPending(false);
    }
  }
  async function run(action: string, data?: unknown, msg?: string) {
    try {
      await mutate(action, data, msg);
    } catch (e) {
      setFailure((e as Error).message);
    }
  }
  function form(
    title: string,
    action: string,
    fields: Field[],
    fixed?: Record<string, unknown>,
    submit?: string,
  ) {
    setDialog({ title, action, fields, fixed, submit });
  }
  function remove(
    model: string,
    id: string,
    label: string,
    warning = "Esta ação não pode ser desfeita.",
  ) {
    form(
      "Excluir " + label,
      model + ".delete",
      [
        {
          name: "confirm",
          label: warning + " Digite EXCLUIR para confirmar.",
          required: true,
        },
      ],
      { id },
      "Excluir definitivamente",
    );
  }
  function clientForm(c?: Client) {
    form(
      c ? "Editar cliente" : "Novo cliente",
      "client.save",
      [
        baseField("name", "Nome da empresa", c?.name),
        baseField("district", "Bairro", c?.district, "text", false),
        baseField("segment", "Segmento", c?.segment, "text", false),
        baseField(
          "tags",
          "Etiquetas (separadas por vírgula)",
          c?.tags,
          "text",
          false,
        ),
        baseField(
          "customData",
          "Campos personalizados (nome: valor, uma linha por campo)",
          c?.customData,
          "textarea",
          false,
        ),
        baseField("notes", "Observações", c?.notes, "textarea", false),
      ],
      c ? { id: c.id } : undefined,
    );
  }
  function contactForm(c?: Contact) {
    if (!w.clients.length) {
      setFailure("Cadastre um cliente primeiro.");
      return;
    }
    form(
      c ? "Editar contato" : "Novo contato",
      "contact.save",
      [
        {
          name: "clientId",
          label: "Cliente",
          options: clientOptions,
          value: c?.clientId,
          required: true,
        },
        baseField("name", "Nome", c?.name),
        baseField("job", "Cargo", c?.job, "text", false),
        baseField("email", "E-mail", c?.email, "email", false),
        baseField("phone", "Telefone / WhatsApp", c?.phone, "tel", false),
        {
          name: "consent",
          label: "Consentimento de contato registrado e verificável",
          type: "checkbox",
          value: !!c?.consentAt,
        },
      ],
      c ? { id: c.id } : undefined,
    );
  }
  function proposalForm(
    p?: Proposal,
    stage = "NEW",
    model?: W["proposalModels"][number],
  ) {
    if (!w.clients.length) {
      setFailure("Cadastre um cliente primeiro.");
      return;
    }
    form(
      p ? "Editar proposta" : "Nova proposta",
      "proposal.save",
      [
        {
          name: "clientId",
          label: "Cliente",
          options: clientOptions,
          value: p?.clientId,
          required: true,
        },
        baseField("title", "Título da proposta", p?.title ?? model?.title),
        {
          name: "assignedToId",
          label: "Responsável comercial",
          options: members,
          value: p?.assignedToId ?? "",
        },
        {
          name: "valueCents",
          label: "Valor (R$)",
          type: "money",
          value: p
            ? p.valueCents / 100
            : model
              ? model.valueCents / 100
              : undefined,
          required: true,
        },
        {
          name: "stage",
          label: "Etapa",
          options: opts(STAGE_NAMES),
          required: true,
          value: p?.stage ?? stage,
        },
        baseField(
          "nextContactAt",
          "Próximo contato",
          dateValue(p?.nextContactAt),
          "date",
          false,
        ),
        baseField(
          "notes",
          "Observações",
          p?.notes ?? model?.notes,
          "textarea",
          false,
        ),
      ],
      p ? { id: p.id } : undefined,
    );
  }
  function proposalModelForm(model?: W["proposalModels"][number]) {
    form(
      model ? "Editar modelo" : "Novo modelo de proposta",
      "proposalModel.save",
      [
        baseField("name", "Nome do modelo", model?.name),
        baseField("title", "Título da proposta", model?.title),
        {
          name: "valueCents",
          label: "Valor sugerido (R$)",
          type: "money",
          required: true,
          value: model ? model.valueCents / 100 : 0,
        },
        baseField(
          "notes",
          "Escopo e condições",
          model?.notes,
          "textarea",
          false,
        ),
      ],
      model ? { id: model.id } : undefined,
    );
  }
  function contractForm(c?: Contract) {
    if (!w.clients.length) {
      setFailure("Cadastre um cliente primeiro.");
      return;
    }
    form(
      c ? "Editar contrato" : "Novo contrato",
      "contract.save",
      [
        {
          name: "clientId",
          label: "Cliente",
          options: clientOptions,
          required: true,
          value: c?.clientId,
        },
        baseField("title", "Título do contrato", c?.title),
        {
          name: "assignedToId",
          label: "Responsável comercial",
          options: members,
          value: c?.assignedToId ?? "",
        },
        {
          name: "monthlyCents",
          label: "Receita mensal recorrente (R$, opcional)",
          type: "money",
          value: c?.monthlyCents != null ? c.monthlyCents / 100 : undefined,
          hint: "Deixe em branco se não houver mensalidade declarada.",
        },
        {
          name: "reminderDays",
          label: "Lembrar antes do vencimento (dias)",
          type: "number",
          min: "1",
          max: "365",
          value: c?.reminderDays ?? 30,
          required: true,
        },
        {
          name: "valueCents",
          label: "Valor total (R$)",
          type: "money",
          value: c ? c.valueCents / 100 : undefined,
          required: true,
        },
        baseField(
          "startAt",
          "Início",
          dateValue(c?.startAt) || dayKey(new Date()),
          "date",
        ),
        baseField("endAt", "Vencimento", dateValue(c?.endAt), "date"),
        {
          name: "status",
          label: "Situação",
          options: opts(CONTRACT_NAMES),
          value: c?.status ?? "ACTIVE",
          required: true,
        },
        baseField("notes", "Observações", c?.notes, "textarea", false),
      ],
      c ? { id: c.id } : undefined,
    );
  }
  function renew(c: Contract) {
    form(
      "Renovar contrato",
      "contract.renew",
      [
        baseField("endAt", "Novo vencimento", undefined, "date"),
        {
          name: "valueCents",
          label: "Novo valor total (R$)",
          type: "money",
          value: c.valueCents / 100,
          required: true,
        },
      ],
      { id: c.id },
      "Confirmar renovação",
    );
  }
  function templateForm(t?: Template) {
    form(
      t ? "Editar modelo" : "Novo modelo",
      "template.save",
      [
        baseField("title", "Nome do modelo", t?.title),
        {
          ...baseField("body", "Mensagem", t?.body, "textarea"),
          hint: "Variáveis: {{contato}}, {{cliente}}, {{proposta}}, {{valor}}, {{empresa}}",
        },
      ],
      t ? { id: t.id } : undefined,
    );
  }
  const follow = (record: Proposal | Contract) =>
    setDialog({ title: "Preparar mensagem", custom: "follow", record });
  function proposalRow(p: Proposal) {
    return (
      <tr key={p.id}>
        <td>
          <strong>{p.title}</strong>
          <small>{clientName(p.clientId)}</small>
        </td>
        <td>{money(p.valueCents)}</td>
        <td>{status(p.stage, STAGE_NAMES[p.stage])}</td>
        <td>{dateLabel(p.lastContactAt)}</td>
        <td>
          <RowActions
            edit={() => proposalForm(p)}
            remove={() => remove("proposal", p.id, "proposta")}
            extra={
              <>
                <button
                  className="btn btn-small btn-outline"
                  onClick={() => follow(p)}
                >
                  Follow-up
                </button>
                <button
                  className="btn btn-small btn-outline"
                  onClick={() =>
                    proposalPdf(p, w).catch((e) =>
                      setFailure((e as Error).message),
                    )
                  }
                >
                  PDF
                </button>
                <button
                  className="btn btn-small btn-outline"
                  onClick={() =>
                    setDialog({
                      title: "Versões · " + p.title,
                      custom: "proposal-history",
                      targetId: p.id,
                    })
                  }
                >
                  Versões
                </button>
              </>
            }
          />
        </td>
      </tr>
    );
  }
  function contractRow(c: Contract) {
    const d = daysBetween(c.endAt);
    return (
      <tr key={c.id}>
        <td>
          <strong>{c.title}</strong>
          <small>{clientName(c.clientId)}</small>
        </td>
        <td>{money(c.valueCents)}</td>
        <td>
          {dateLabel(c.endAt)}
          <small
            className={d <= 30 && c.status === "ACTIVE" ? "danger-text" : ""}
          >
            {c.status === "ACTIVE"
              ? d < 0
                ? "Vencido há " + Math.abs(d) + " dias"
                : d === 0
                  ? "Vence hoje"
                  : d + " dias restantes"
              : CONTRACT_NAMES[c.status]}
          </small>
        </td>
        <td>{status(c.status, CONTRACT_NAMES[c.status])}</td>
        <td>
          <RowActions
            edit={() => contractForm(c)}
            remove={() => remove("contract", c.id, "contrato")}
            extra={
              <>
                {c.status === "ACTIVE" && (
                  <button
                    className="btn btn-small btn-primary"
                    onClick={() => renew(c)}
                  >
                    Renovar
                  </button>
                )}
                <button
                  className="btn btn-small btn-outline"
                  onClick={() => follow(c)}
                >
                  Mensagem
                </button>
              </>
            }
          />
        </td>
      </tr>
    );
  }
  return (
    <Shell
      actor={actor}
      company={w.tenant.name}
      demo={w.tenant.demo}
      nav={nav}
      active={active}
      setActive={navigate}
      onSearch={() => {
        setGlobalSearch(true);
        setSearchText("");
      }}
      onQuick={() => setQuick(true)}
    >
      {w.tenant.demo && (
        <div className="demo-banner">
          <span>
            <strong>Modo demonstração</strong> · Experimente com dados fictícios
            e isolados.
          </span>
          <a href="/cadastro">
            Criar minha conta <ArrowRight size={15} />
          </a>
        </div>
      )}
      {notice && (
        <div className="notice success" role="status">
          <CheckCircle2 size={18} />
          {notice}
          <button aria-label="Dispensar aviso" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}
      {failure && (
        <div className="notice error" role="alert">
          <AlertCircle size={18} />
          {failure}
          <button aria-label="Dispensar erro" onClick={() => setFailure("")}>
            ×
          </button>
        </div>
      )}
      {pending && (
        <div role="status" className="loading-line">
          Atualizando dados…
        </div>
      )}
      {active === "overview" && (
        <>
          <Header
            kicker="PAINEL COMERCIAL"
            title={"Olá, " + actor.name.split(" ")[0] + "."}
            description="Acompanhe sua carteira e priorize as oportunidades que precisam de atenção."
            actions={
              <>
                <button
                  className="btn btn-outline"
                  onClick={() => navigate("reports")}
                >
                  <ChartNoAxesCombined size={17} /> Relatórios
                </button>
                <Add label="Nova proposta" onClick={() => proposalForm()} />
              </>
            }
          />
          <CommercialDashboard
            w={w}
            follow={follow}
            renew={renew}
            navigate={navigate}
          />
        </>
      )}
      {active === "clients" && (
        <>
          <Header
            kicker="CRM"
            title="Clientes e contatos"
            description="Centralize as empresas e as pessoas com quem você negocia."
            actions={
              <>
                <button
                  className="btn btn-outline"
                  onClick={() =>
                    setDialog({
                      title: "Importar clientes",
                      custom: "import",
                      kind: "clients",
                    })
                  }
                >
                  <Upload size={17} /> Importar planilha
                </button>
                <Add
                  label={tab === "clients" ? "Novo cliente" : "Novo contato"}
                  onClick={() =>
                    tab === "clients" ? clientForm() : contactForm()
                  }
                />
              </>
            }
          />
          <section className="panel">
            <div className="toolbar">
              <div className="segmented">
                <button
                  aria-pressed={tab === "clients"}
                  onClick={() => {
                    setTab("clients");
                    setQuery("");
                  }}
                >
                  Clientes ({w.clients.length})
                </button>
                <button
                  aria-pressed={tab === "contacts"}
                  onClick={() => {
                    setTab("contacts");
                    setQuery("");
                  }}
                >
                  Contatos ({w.contacts.length})
                </button>
              </div>
              <SearchField value={query} onChange={setQuery} />
              {tab === "contacts" && (
                <select
                  aria-label="Filtrar cliente"
                  value={clientFilter}
                  onChange={(e) => setClientFilter(e.target.value)}
                >
                  <option value="all">Todos os clientes</option>
                  {clientOptions.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {tab === "clients" ? (
              <>
                {w.clients.filter((c) =>
                  match(
                    c.name +
                      " " +
                      c.district +
                      " " +
                      c.segment +
                      " " +
                      c.tags +
                      " " +
                      c.customData,
                  ),
                ).length ? (
                  <Table
                    headers={[
                      "Empresa",
                      "Bairro",
                      "Segmento",
                      "Propostas",
                      "Ações",
                    ]}
                  >
                    {w.clients
                      .filter((c) =>
                        match(
                          c.name +
                            " " +
                            c.district +
                            " " +
                            c.segment +
                            " " +
                            c.tags +
                            " " +
                            c.customData,
                        ),
                      )
                      .map((c) => (
                        <tr key={c.id}>
                          <td>
                            <div className="client-cell">
                              <div className="letter-icon">{c.name[0]}</div>
                              <div>
                                <strong>{c.name}</strong>
                                <small>
                                  {
                                    w.contacts.filter(
                                      (t) => t.clientId === c.id,
                                    ).length
                                  }{" "}
                                  contato(s)
                                </small>
                              </div>
                            </div>
                          </td>
                          <td>{c.district || "—"}</td>
                          <td>{c.segment || "—"}</td>
                          <td>
                            {
                              w.proposals.filter((p) => p.clientId === c.id)
                                .length
                            }
                          </td>
                          <td>
                            <RowActions
                              edit={() => clientForm(c)}
                              remove={() =>
                                remove(
                                  "client",
                                  c.id,
                                  "cliente",
                                  "Excluir o cliente também remove seus contatos, propostas e contratos.",
                                )
                              }
                              extra={
                                <>
                                  <button
                                    className="btn btn-small btn-outline"
                                    onClick={() =>
                                      setDialog({
                                        title: "Histórico · " + c.name,
                                        custom: "client-history",
                                        targetId: c.id,
                                      })
                                    }
                                  >
                                    Histórico
                                  </button>
                                  <button
                                    className="btn btn-small btn-outline"
                                    onClick={() => {
                                      setTab("contacts");
                                      setClientFilter(c.id);
                                      setQuery("");
                                    }}
                                  >
                                    Contatos
                                  </button>
                                </>
                              }
                            />
                          </td>
                        </tr>
                      ))}
                  </Table>
                ) : (
                  <Empty
                    text="Nenhum cliente encontrado."
                    action={
                      <Add label="Novo cliente" onClick={() => clientForm()} />
                    }
                  />
                )}
              </>
            ) : (
              <>
                {w.contacts.filter(
                  (c) =>
                    match(c.name + " " + clientName(c.clientId)) &&
                    (clientFilter === "all" || c.clientId === clientFilter),
                ).length ? (
                  <Table
                    headers={[
                      "Contato",
                      "Cliente",
                      "E-mail",
                      "Telefone",
                      "Ações",
                    ]}
                  >
                    {w.contacts
                      .filter(
                        (c) =>
                          match(c.name + " " + clientName(c.clientId)) &&
                          (clientFilter === "all" ||
                            c.clientId === clientFilter),
                      )
                      .map((c) => (
                        <tr key={c.id}>
                          <td>
                            <strong>{c.name}</strong>
                            <small>{c.job || "Contato"}</small>
                          </td>
                          <td>{clientName(c.clientId)}</td>
                          <td>{c.email || "—"}</td>
                          <td>{c.phone || "—"}</td>
                          <td>
                            <RowActions
                              edit={() => contactForm(c)}
                              remove={() => remove("contact", c.id, "contato")}
                            />
                          </td>
                        </tr>
                      ))}
                  </Table>
                ) : (
                  <Empty
                    text="Nenhum contato encontrado."
                    action={
                      <Add label="Novo contato" onClick={() => contactForm()} />
                    }
                  />
                )}
              </>
            )}
          </section>
        </>
      )}
      {active === "deals" && (
        <>
          <Header
            kicker="PIPELINE"
            title="Negociações"
            description="Acompanhe propostas em cada etapa até o fechamento."
            actions={
              <>
                <button
                  className="btn btn-outline"
                  onClick={() =>
                    setDialog({
                      title: "Importar propostas",
                      custom: "import",
                      kind: "proposals",
                    })
                  }
                >
                  <Upload size={16} /> Importar planilha
                </button>
                <Add label="Nova proposta" onClick={() => proposalForm()} />
              </>
            }
          />
          <details className="panel panel-padding model-panel">
            <summary>Modelos de propostas ({w.proposalModels.length})</summary>
            <button
              className="btn btn-outline btn-small"
              onClick={() => proposalModelForm()}
            >
              Novo modelo de proposta
            </button>
            {w.proposalModels.length === 0 ? (
              <p className="muted">
                Salve títulos, valores e escopos reutilizáveis. Nenhum cliente é
                vinculado ao modelo.
              </p>
            ) : (
              w.proposalModels.map((model) => (
                <div className="simple-line" key={model.id}>
                  <div>
                    <strong>{model.name}</strong>
                    <small>
                      {model.title} · {money(model.valueCents)}
                    </small>
                  </div>
                  <div className="row-actions">
                    <button
                      className="btn btn-outline btn-small"
                      onClick={() => proposalForm(undefined, "NEW", model)}
                    >
                      Usar modelo
                    </button>
                    <RowActions
                      edit={() => proposalModelForm(model)}
                      remove={() =>
                        remove("proposalModel", model.id, "modelo de proposta")
                      }
                    />
                  </div>
                </div>
              ))
            )}
          </details>
          <div className="toolbar standalone">
            <div className="segmented">
              <button
                aria-pressed={view === "board"}
                onClick={() => (setView("board"), setFilter("all"))}
              >
                Kanban
              </button>
              <button
                aria-pressed={view === "table"}
                onClick={() => setView("table")}
              >
                Lista
              </button>
            </div>
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Buscar proposta…"
            />
            {view === "table" && (
              <select
                aria-label="Filtrar etapa"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">Todas as etapas</option>
                {opts(STAGE_NAMES).map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            )}
          </div>
          {view === "board" ? (
            <div className="kanban" aria-label="Kanban de negociações">
              {STAGES.map((stage) => (
                <section
                  className="kanban-col"
                  key={stage}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData("text/plain");
                    if (id) void run("proposal.stage", { id, stage });
                  }}
                >
                  <header>
                    <span>
                      <i className={"stage-dot dot-" + stage.toLowerCase()} />
                      <strong>{STAGE_NAMES[stage]}</strong>
                      <small>
                        {filtered.filter((p) => p.stage === stage).length}
                      </small>
                    </span>
                    <button
                      className="icon-btn"
                      onClick={() => proposalForm(undefined, stage)}
                      aria-label={"Nova proposta em " + STAGE_NAMES[stage]}
                    >
                      <Plus size={17} />
                    </button>
                  </header>
                  <div className="kanban-sum">
                    {money(sum(filtered.filter((p) => p.stage === stage)))}
                  </div>
                  {filtered
                    .filter((p) => p.stage === stage)
                    .map((p) => (
                      <article
                        className="deal-card"
                        key={p.id}
                        draggable
                        onDragStart={(e) =>
                          e.dataTransfer.setData("text/plain", p.id)
                        }
                      >
                        <button
                          className="deal-title"
                          onClick={() => proposalForm(p)}
                        >
                          {p.title}
                        </button>
                        <small>{clientName(p.clientId)}</small>
                        <strong>{money(p.valueCents)}</strong>
                        {isStale(p) && (
                          <span className="deal-alert">
                            <Clock size={13} /> Sem retorno
                          </span>
                        )}
                        <div className="deal-controls">
                          <label className="sr-only" htmlFor={"stage-" + p.id}>
                            Etapa de {p.title}
                          </label>
                          <select
                            id={"stage-" + p.id}
                            value={p.stage}
                            onChange={(e) =>
                              void run("proposal.stage", {
                                id: p.id,
                                stage: e.target.value,
                              })
                            }
                          >
                            {opts(STAGE_NAMES).map((s) => (
                              <option key={s.value} value={s.value}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                          <button
                            title="Follow-up"
                            aria-label={"Follow-up " + p.title}
                            className="icon-btn"
                            onClick={() => follow(p)}
                          >
                            <MessageSquareText size={17} />
                          </button>
                        </div>
                        <div className="deal-document-actions">
                          <button
                            className="icon-btn"
                            title="Baixar proposta em PDF"
                            aria-label={"PDF de " + p.title}
                            onClick={() =>
                              proposalPdf(p, w).catch((e) =>
                                setFailure((e as Error).message),
                              )
                            }
                          >
                            <FileDown size={16} />
                          </button>
                          <button
                            className="icon-btn"
                            title="Histórico de versões"
                            aria-label={"Versões de " + p.title}
                            onClick={() =>
                              setDialog({
                                title: "Versões · " + p.title,
                                custom: "proposal-history",
                                targetId: p.id,
                              })
                            }
                          >
                            <History size={16} />
                          </button>
                        </div>
                      </article>
                    ))}
                  {!filtered.filter((p) => p.stage === stage).length && (
                    <p className="kanban-empty">Nenhuma proposta</p>
                  )}
                </section>
              ))}
            </div>
          ) : (
            <section className="panel">
              {filtered.length ? (
                <Table
                  headers={[
                    "Proposta",
                    "Valor",
                    "Etapa",
                    "Último contato",
                    "Ações",
                  ]}
                >
                  {filtered.map(proposalRow)}
                </Table>
              ) : (
                <Empty text="Nenhuma oportunidade encontrada." />
              )}
            </section>
          )}
        </>
      )}
      {active === "alerts" && (
        <>
          <Header
            kicker="ACOMPANHAMENTO"
            title="Pendências comerciais"
            description="Propostas enviadas ou em negociação há 7 dias sem contato, ou follow-up agendado para hoje ou antes."
          />
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>{alerts.length} propostas precisam de atenção</h2>
                <p>{money(sum(alerts))} em receita potencial</p>
              </div>
              <SearchField value={query} onChange={setQuery} />
            </div>
            {alerts.filter((p) => match(p.title + " " + clientName(p.clientId)))
              .length ? (
              <Table headers={["Proposta", "Valor", "Sem contato", "Ações"]}>
                {alerts
                  .filter((p) => match(p.title + " " + clientName(p.clientId)))
                  .map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{clientName(p.clientId)}</strong>
                        <small>{p.title}</small>
                      </td>
                      <td>{money(p.valueCents)}</td>
                      <td>
                        <span className="status status-sent">
                          {Math.max(0, -daysBetween(p.lastContactAt))} dias
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="btn btn-small btn-primary"
                            onClick={() => follow(p)}
                          >
                            Preparar mensagem
                          </button>
                          <button
                            className="btn btn-small btn-outline"
                            onClick={() =>
                              void run(
                                "proposal.followup",
                                { id: p.id },
                                "Contato registrado.",
                              )
                            }
                          >
                            Registrar contato
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </Table>
            ) : (
              <Empty text="Nenhuma pendência encontrada." />
            )}
          </section>
        </>
      )}
      {active === "contracts" && (
        <>
          <Header
            kicker="RENOVAÇÕES"
            title="Contratos"
            description="Antecipe vencimentos e mantenha a receita recorrente."
            actions={
              <Add label="Novo contrato" onClick={() => contractForm()} />
            }
          />
          <div className="contract-layout">
            <section className="panel calendar-panel">
              <div className="panel-head">
                <div>
                  <h2>
                    {new Intl.DateTimeFormat("pt-BR", {
                      month: "long",
                      year: "numeric",
                    }).format(month)}
                  </h2>
                  <p>Calendário de vencimentos</p>
                </div>
                <div className="row-actions">
                  <button
                    className="icon-btn"
                    aria-label="Mês anterior"
                    onClick={() =>
                      setMonth(
                        new Date(
                          month.getFullYear(),
                          month.getMonth() - 1,
                          1,
                          12,
                        ),
                      )
                    }
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label="Próximo mês"
                    onClick={() =>
                      setMonth(
                        new Date(
                          month.getFullYear(),
                          month.getMonth() + 1,
                          1,
                          12,
                        ),
                      )
                    }
                  >
                    <ChevronRight />
                  </button>
                </div>
              </div>
              <div className="calendar-grid">
                {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((d) => (
                  <div className="calendar-day" key={d}>
                    {d}
                  </div>
                ))}
                {Array.from({ length: month.getDay() }, (_, i) => (
                  <div className="calendar-cell blank" key={"blank" + i} />
                ))}
                {Array.from(
                  {
                    length: new Date(
                      month.getFullYear(),
                      month.getMonth() + 1,
                      0,
                    ).getDate(),
                  },
                  (_, i) => {
                    const key =
                      month.getFullYear() +
                      "-" +
                      String(month.getMonth() + 1).padStart(2, "0") +
                      "-" +
                      String(i + 1).padStart(2, "0");
                    const events = w.contracts.filter(
                      (c) => dayKey(c.endAt) === key && c.status === "ACTIVE",
                    );
                    return (
                      <div
                        key={key}
                        className={
                          "calendar-cell " +
                          (key === dayKey(new Date()) ? "today" : "")
                        }
                      >
                        <span>{i + 1}</span>
                        {events.map((c) => (
                          <button
                            key={c.id}
                            className="calendar-event"
                            onClick={() => contractForm(c)}
                            title={c.title}
                          >
                            {clientName(c.clientId)}
                          </button>
                        ))}
                      </div>
                    );
                  },
                )}
              </div>
            </section>
            <section className="panel calendar-list">
              <div className="panel-head">
                <div>
                  <h2>A vencer</h2>
                  <p>Próximos 30 dias ou vencidos</p>
                </div>
                <span className="count-tag">{expiring.length}</span>
              </div>
              {expiring.length ? (
                expiring.map((c) => (
                  <article className="priority-item" key={c.id}>
                    <div className="priority-icon">
                      <CalendarDays size={18} />
                    </div>
                    <div>
                      <strong>{clientName(c.clientId)}</strong>
                      <p>{c.title}</p>
                      <small>
                        {dateLabel(c.endAt)} · {money(c.valueCents)}
                      </small>
                    </div>
                    <button
                      className="icon-btn"
                      aria-label={"Renovar " + c.title}
                      onClick={() => renew(c)}
                    >
                      <ArrowUpRight size={18} />
                    </button>
                  </article>
                ))
              ) : (
                <Empty text="Nenhuma renovação próxima." />
              )}
            </section>
          </div>
          <section className="panel">
            <div className="toolbar">
              <h2>Todos os contratos</h2>
              <SearchField value={query} onChange={setQuery} />
              <select
                aria-label="Filtrar situação"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">Todas as situações</option>
                {opts(CONTRACT_NAMES).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            {contracts.length ? (
              <Table
                headers={["Contrato", "Valor", "Vencimento", "Status", "Ações"]}
              >
                {contracts.map(contractRow)}
              </Table>
            ) : (
              <Empty text="Nenhum contrato encontrado." />
            )}
          </section>
        </>
      )}
      {active === "reports" && (
        <>
          <Header
            kicker="INTELIGÊNCIA COMERCIAL"
            title="Desempenho comercial"
            description="Resultados da carteira atual, com valores brutos de propostas."
            actions={
              <button
                className="btn btn-outline"
                onClick={() =>
                  download(
                    "relatorio-comercial.csv",
                    "etapa,quantidade,valor_brl\n" +
                      STAGES.map((s) => {
                        const a = w.proposals.filter((p) => p.stage === s);
                        return [
                          STAGE_NAMES[s],
                          a.length,
                          (sum(a) / 100).toFixed(2),
                        ].join(",");
                      }).join("\n"),
                    "text/csv;charset=utf-8",
                  )
                }
              >
                <Download size={17} /> Exportar relatório
              </button>
            }
          />
          <div className="metric-grid">
            <article className="metric">
              <span>Taxa de fechamento</span>
              <strong>
                {won.length + lost.length
                  ? Math.round((won.length / (won.length + lost.length)) * 100)
                  : 0}
                %
              </strong>
              <small>Ganhos ÷ (ganhos + perdas)</small>
            </article>
            <article className="metric">
              <span>Ticket médio ganho</span>
              <strong>{money(won.length ? sum(won) / won.length : 0)}</strong>
              <small>{won.length} negócios</small>
            </article>
            <article className="metric">
              <span>Receita perdida</span>
              <strong>{money(sum(lost))}</strong>
              <small>{lost.length} negócios perdidos</small>
            </article>
            <article className="metric">
              <span>Contratos ativos</span>
              <strong>
                {money(sum(w.contracts.filter((c) => c.status === "ACTIVE")))}
              </strong>
              <small>Valor total contratual</small>
            </article>
          </div>
          <div className="dashboard-grid">
            <section className="panel">
              <div className="panel-head">
                <h2>Resultado por etapa</h2>
              </div>
              <Table headers={["Etapa", "Quantidade", "Valor"]}>
                {STAGES.map((s) => (
                  <tr key={s}>
                    <td>{status(s, STAGE_NAMES[s])}</td>
                    <td>{w.proposals.filter((p) => p.stage === s).length}</td>
                    <td>
                      {money(sum(w.proposals.filter((p) => p.stage === s)))}
                    </td>
                  </tr>
                ))}
              </Table>
            </section>
            <section className="panel">
              <div className="panel-head">
                <h2>Receita por mês de fechamento</h2>
                <p>Últimos 6 meses · negócios ganhos</p>
              </div>
              <div className="report-bars">
                {Array.from({ length: 6 }, (_, i) => {
                  const d = new Date(
                      new Date().getFullYear(),
                      new Date().getMonth() - 5 + i,
                      1,
                      12,
                    ),
                    key =
                      d.getFullYear() +
                      "-" +
                      String(d.getMonth() + 1).padStart(2, "0");
                  return {
                    name: new Intl.DateTimeFormat("pt-BR", {
                      month: "short",
                    }).format(d),
                    value: sum(
                      won.filter(
                        (p) => p.closedAt && dayKey(p.closedAt).startsWith(key),
                      ),
                    ),
                  };
                }).map((r, i, all) => (
                  <div className="report-bar" key={i}>
                    <span>{money(r.value)}</span>
                    <div
                      style={{
                        height: Math.max(
                          3,
                          (r.value / Math.max(1, ...all.map((r) => r.value))) *
                            120,
                        ),
                      }}
                    />
                    <small>{r.name}</small>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <section className="panel">
            <div className="panel-head">
              <h2>Carteira por cliente</h2>
            </div>
            {w.clients.length ? (
              <Table
                headers={[
                  "Cliente",
                  "Em aberto",
                  "Fechado",
                  "Contratos ativos",
                ]}
              >
                {w.clients.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong>
                    </td>
                    <td>
                      {money(sum(open.filter((p) => p.clientId === c.id)))}
                    </td>
                    <td>
                      {money(sum(won.filter((p) => p.clientId === c.id)))}
                    </td>
                    <td>
                      {money(
                        sum(
                          w.contracts.filter(
                            (x) => x.clientId === c.id && x.status === "ACTIVE",
                          ),
                        ),
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Empty text="Nenhum cliente cadastrado." />
            )}
          </section>
        </>
      )}
      {active === "templates" && (
        <>
          <Header
            kicker="FOLLOW-UP"
            title="Modelos de mensagens"
            description="Personalize abordagens e abra o WhatsApp quando decidir. Nenhum envio automático."
            actions={<Add label="Novo modelo" onClick={() => templateForm()} />}
          />
          <div className="template-list">
            {w.templates.map((t) => (
              <article className="panel template" key={t.id}>
                <MessageSquareText size={22} />
                <div>
                  <h2>{t.title}</h2>
                  <p>{t.body}</p>
                  <RowActions
                    edit={() => templateForm(t)}
                    remove={() => remove("template", t.id, "modelo")}
                  />
                </div>
              </article>
            ))}
            {!w.templates.length && (
              <Empty text="Nenhum modelo. Crie sua primeira mensagem." />
            )}
          </div>
          <section className="panel panel-padding">
            <h2>Variáveis disponíveis</h2>
            <p className="muted">
              {
                "{{contato}} · {{cliente}} · {{proposta}} · {{valor}} · {{empresa}}"
              }
            </p>
            <p>
              Selecione uma proposta ou contrato e prepare a mensagem antes de
              abrir o WhatsApp.
            </p>
          </section>
        </>
      )}
      {active === "intelligence" &&
        (feature("intelligence") ? (
          <IntelligencePanel
            w={w}
            follow={follow}
            canUseAI={actor.role === "OWNER"}
          />
        ) : (
          <section className="panel panel-padding">
            <Header title="Retomio Intelligence" />
            <Empty
              text="Disponível a partir do plano Profissional ou durante a avaliação."
              action={
                <button
                  className="btn btn-primary"
                  onClick={() => navigate("settings")}
                >
                  Consultar planos
                </button>
              }
            />
          </section>
        ))}
      {active === "automations" &&
        (feature("automation") ? (
          <AutomationPanel w={w} actor={actor} mutate={mutate} />
        ) : (
          <section className="panel panel-padding">
            <Header title="Automações" />
            <Empty
              text="Disponível no Business ou durante a avaliação."
              action={
                <button
                  className="btn btn-primary"
                  onClick={() => navigate("settings")}
                >
                  Consultar planos
                </button>
              }
            />
          </section>
        ))}
      {active === "agenda" && <AgendaPanel w={w} mutate={mutate} />}
      {active === "settings" && (
        <>
          <Header
            kicker="ADMINISTRAÇÃO"
            title="Configurações"
            description="Gerencie sua conta, equipe e dados."
          />
          <section className="panel panel-padding settings-block">
            <div>
              <h2>Minha conta</h2>
              <p>
                {actor.name} ·{" "}
                {actor.demo ? "Conta de demonstração" : actor.email}
              </p>
            </div>
            {!actor.demo && (
              <button
                className="btn btn-outline"
                onClick={() =>
                  form("Alterar senha", "team.password", [
                    baseField("current", "Senha atual", undefined, "password"),
                    baseField(
                      "newPassword",
                      "Nova senha",
                      undefined,
                      "password",
                    ),
                  ])
                }
              >
                Alterar senha
              </button>
            )}
          </section>
          {!actor.demo && <AccountSecurity />}
          {actor.role === "OWNER" && (
            <>
              <section className="panel panel-padding settings-block">
                <div>
                  <h2>Empresa</h2>
                  <p>
                    {w.tenant.name} · {w.tenant.sector}
                  </p>
                </div>
                <button
                  className="btn btn-outline"
                  onClick={() =>
                    form("Editar empresa", "tenant.update", [
                      baseField("name", "Nome", w.tenant.name),
                      {
                        name: "sector",
                        label: "Segmento",
                        options: SECTORS.map((s) => ({ value: s, label: s })),
                        value: w.tenant.sector,
                        required: true,
                      },
                    ])
                  }
                >
                  Editar empresa
                </button>
              </section>
              {w.tenant.plan?.code && !actor.demo && (
                <section className="panel panel-padding">
                  <h2>Catálogo de planos</h2>
                  <p className="muted">
                    {w.tenant.trialEndsAt
                      ? "Avaliação até " + dateLabel(w.tenant.trialEndsAt)
                      : "Condição atual"}{" "}
                    · A seleção não inicia pagamentos.
                  </p>
                  <div className="catalog-list">
                    {w.plans.map((p) => (
                      <div className="simple-line" key={p.id}>
                        <div>
                          <strong>{p.name}</strong>
                          <small>
                            {money(p.monthlyCents)}/mês
                            {p.annualCents
                              ? " · " + money(p.annualCents) + "/ano"
                              : ""}
                          </small>
                        </div>
                        <button
                          className="btn btn-outline btn-small"
                          disabled={
                            w.tenant.plan?.id === p.id ||
                            pending ||
                            w.tenant.billing === "ACTIVE" ||
                            w.portalEnabled
                          }
                          onClick={() =>
                            run(
                              "billing.selectPlan",
                              { planId: p.id },
                              "Plano selecionado; nenhuma cobrança realizada.",
                            )
                          }
                        >
                          {w.tenant.plan?.id === p.id ? "Atual" : "Selecionar"}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Equipe</h2>
                    <p>Funcionários acessam apenas esta empresa.</p>
                  </div>
                  {!actor.demo && (
                    <Add
                      label="Novo funcionário"
                      onClick={() =>
                        form("Cadastrar funcionário", "team.add", [
                          baseField("name", "Nome"),
                          baseField("email", "E-mail", undefined, "email"),
                          baseField(
                            "password",
                            "Senha inicial (12+ caracteres)",
                            undefined,
                            "password",
                          ),
                        ])
                      }
                    />
                  )}
                </div>
                <Table
                  headers={["Nome", "E-mail", "Função", "Status", "Ações"]}
                >
                  {w.team.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.name}</strong>
                      </td>
                      <td>{actor.demo ? "Demonstração" : u.email}</td>
                      <td>{ROLE_NAMES[u.role]}</td>
                      <td>
                        {status(
                          u.active ? "active" : "cancelled",
                          u.active ? "Ativo" : "Inativo",
                        )}
                      </td>
                      <td>
                        {u.role === "STAFF" && (
                          <RowActions
                            remove={() => remove("team", u.id, "funcionário")}
                            extra={
                              <button
                                className="btn btn-outline btn-small"
                                onClick={() =>
                                  void run("team.active", {
                                    id: u.id,
                                    active: !u.active,
                                  })
                                }
                              >
                                {u.active ? "Desativar" : "Reativar"}
                              </button>
                            }
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </Table>
              </section>
              <section className="panel panel-padding settings-block">
                <div>
                  <h2>Plano e cobrança</h2>
                  <p>
                    {w.tenant.plan?.name ?? "Sem plano atribuído"} ·{" "}
                    {BILLING_NAMES[w.tenant.billing]}
                  </p>
                  {w.tenant.plan && (
                    <p>
                      Implantação: {money(w.tenant.plan.setupCents)} ·
                      Mensalidade: {money(w.tenant.plan.monthlyCents)}
                    </p>
                  )}
                  <small className="muted">
                    A cobrança manual é gerenciada pela administração. A
                    contratação online depende da configuração do Stripe.
                  </small>
                </div>
                <div className="row-actions">
                  {w.checkoutEnabled && (
                    <button
                      className="btn btn-primary"
                      onClick={async () => {
                        try {
                          const res = await api<{ url: string }>(
                            "billing.checkout",
                          );
                          location.assign(res.url);
                        } catch (e) {
                          setFailure((e as Error).message);
                        }
                      }}
                    >
                      Contratar mensal
                    </button>
                  )}
                  {w.annualCheckoutEnabled && (
                    <button
                      className="btn btn-primary"
                      onClick={async () => {
                        try {
                          const res = await api<{ url: string }>(
                            "billing.checkout",
                            { interval: "year" },
                          );
                          location.assign(res.url);
                        } catch (e) {
                          setFailure((e as Error).message);
                        }
                      }}
                    >
                      Contratar anual
                    </button>
                  )}
                  {w.portalEnabled && (
                    <button
                      className="btn btn-outline"
                      onClick={async () => {
                        try {
                          setInvoiceList(await api("billing.invoices"));
                        } catch (e) {
                          setFailure((e as Error).message);
                        }
                      }}
                    >
                      Histórico de cobranças
                    </button>
                  )}
                  {w.portalEnabled && (
                    <button
                      className="btn btn-outline"
                      onClick={async () => {
                        try {
                          const res = await api<{ url: string }>(
                            "billing.portal",
                          );
                          location.assign(res.url);
                        } catch (e) {
                          setFailure((e as Error).message);
                        }
                      }}
                    >
                      Portal de cobrança
                    </button>
                  )}
                </div>
              </section>
              {invoiceList !== null && (
                <section className="panel panel-padding">
                  <h2>Últimas cobranças Stripe</h2>
                  {invoiceList.length ? (
                    <Table
                      headers={[
                        "Data",
                        "Número",
                        "Status",
                        "Valor pago",
                        "Comprovante",
                      ]}
                    >
                      {invoiceList.map((i) => (
                        <tr key={i.id}>
                          <td>{dateLabel(i.createdAt)}</td>
                          <td>{i.number ?? "—"}</td>
                          <td>{i.status ?? "—"}</td>
                          <td>
                            {i.currency === "brl"
                              ? money(i.amountPaid)
                              : i.amountPaid / 100 +
                                " " +
                                i.currency.toUpperCase()}
                          </td>
                          <td>
                            {i.url ? (
                              <a
                                className="text-link"
                                href={i.url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Abrir fatura
                              </a>
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <p>Nenhuma cobrança disponível.</p>
                  )}
                </section>
              )}
              <section className="panel panel-padding settings-block">
                <div>
                  <h2>Privacidade e dados</h2>
                  <p>
                    Exporte os registros comerciais, equipe e auditoria em JSON.
                  </p>
                </div>
                <div className="row-actions">
                  <button
                    className="btn btn-outline"
                    onClick={async () => {
                      try {
                        download(
                          "retomio-exportacao.json",
                          JSON.stringify(await api("tenant.export"), null, 2),
                        );
                        setNotice("Exportação gerada.");
                      } catch (e) {
                        setFailure((e as Error).message);
                      }
                    }}
                  >
                    <Download size={16} /> Exportar dados
                  </button>
                  <button
                    className="btn btn-danger-quiet"
                    onClick={() =>
                      form(
                        "Excluir empresa",
                        "tenant.delete",
                        [
                          {
                            name: "confirmation",
                            label:
                              "Todos os dados da empresa, inclusive equipe e auditoria, serão apagados. Digite EXCLUIR.",
                            required: true,
                          },
                        ],
                        {},
                        "Excluir empresa",
                      )
                    }
                  >
                    Excluir empresa
                  </button>
                </div>
              </section>
              <section className="panel">
                <div className="panel-head">
                  <h2>Auditoria · últimas 100 ações</h2>
                </div>
                {w.audit.length ? (
                  <Table headers={["Data", "Ação", "Registro", "Responsável"]}>
                    {w.audit.map((x) => (
                      <tr key={x.id}>
                        <td>{dateLabel(x.createdAt)}</td>
                        <td>{x.action}</td>
                        <td className="wrap-id">{x.target}</td>
                        <td>
                          {w.team.find((u) => u.id === x.actorId)?.name ??
                            "Usuário removido"}
                        </td>
                      </tr>
                    ))}
                  </Table>
                ) : (
                  <Empty text="Nenhuma ação registrada." />
                )}
              </section>
            </>
          )}
        </>
      )}
      {!actor.demo && (
        <LocalNotifications
          visible={active === "settings"}
          count={
            w.proposals.filter((p) => isStale(p)).length +
            w.contracts.filter((c) => isExpiring(c)).length
          }
        />
      )}
      {quick && (
        <Modal title="Ação rápida" close={() => setQuick(false)}>
          <div className="quick-menu">
            {[
              ["Novo cliente", () => clientForm()],
              ["Nova proposta", () => proposalForm()],
              ["Novo contrato", () => contractForm()],
              ["Abrir agenda", () => navigate("agenda")],
            ].map(([label, action]) => (
              <button
                className="btn btn-outline"
                key={String(label)}
                onClick={() => {
                  setQuick(false);
                  (action as () => void)();
                }}
              >
                {String(label)} <ArrowRight size={16} />
              </button>
            ))}
          </div>
        </Modal>
      )}
      {globalSearch && (
        <Modal
          title="Buscar em Retomio"
          close={() => {
            setGlobalSearch(false);
            setSearchText("");
          }}
        >
          <div className="form-grid">
            <label>
              <span>Buscar clientes, propostas e contratos</span>
              <input
                autoFocus
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Digite para buscar…"
              />
            </label>
            <div className="global-results">
              {searchText.trim() ? (
                [
                  ...w.clients.map((c) => ({
                    id: c.id,
                    name: c.name,
                    type: "Cliente",
                    action: () => {
                      navigate("clients");
                      setQuery(c.name);
                      setTab("clients");
                    },
                  })),
                  ...w.proposals.map((p) => ({
                    id: p.id,
                    name: p.title,
                    type: "Proposta",
                    action: () => proposalForm(p),
                  })),
                  ...w.contracts.map((c) => ({
                    id: c.id,
                    name: c.title,
                    type: "Contrato",
                    action: () => contractForm(c),
                  })),
                ]
                  .filter((x) =>
                    x.name.toLowerCase().includes(searchText.toLowerCase()),
                  )
                  .slice(0, 30)
                  .map((x) => (
                    <button
                      className="search-result"
                      key={x.id}
                      onClick={() => {
                        setGlobalSearch(false);
                        setSearchText("");
                        x.action();
                      }}
                    >
                      <span>{x.name}</span>
                      <small>{x.type}</small>
                    </button>
                  ))
              ) : (
                <p className="muted">Digite parte do nome ou título.</p>
              )}
            </div>
          </div>
        </Modal>
      )}
      {dialog && (
        <Modal title={dialog.title} close={() => setDialog(null)}>
          {"custom" in dialog ? (
            dialog.custom === "follow" && dialog.record ? (
              <FollowForm
                record={dialog.record}
                w={w}
                close={() => setDialog(null)}
                onRecord={async (id) => {
                  await mutate(
                    "proposal.followup",
                    { id },
                    "Contato registrado.",
                  );
                  setDialog(null);
                }}
              />
            ) : dialog.custom === "client-history" && dialog.targetId ? (
              <ClientHistory w={w} id={dialog.targetId} mutate={mutate} />
            ) : dialog.custom === "proposal-history" && dialog.targetId ? (
              <ProposalHistory w={w} id={dialog.targetId} />
            ) : (
              <ImportForm
                kind={dialog.kind ?? "clients"}
                close={() => setDialog(null)}
                onImport={async (kind, csv) => {
                  await mutate("import.csv", { kind, csv });
                  setDialog(null);
                }}
              />
            )
          ) : (
            <DataForm
              fields={dialog.fields}
              submit={dialog.submit}
              close={() => setDialog(null)}
              onSubmit={async (data) => {
                if (
                  dialog.action.endsWith(".delete") &&
                  dialog.action !== "tenant.delete" &&
                  data.confirm !== "EXCLUIR"
                )
                  throw new Error("Digite EXCLUIR para confirmar.");
                delete data.confirm;
                await mutate(dialog.action, { ...data, ...dialog.fixed });
                setDialog(null);
              }}
            />
          )}
        </Modal>
      )}
    </Shell>
  );
}
function FollowForm({
  record,
  w,
  close,
  onRecord,
}: {
  record: Proposal | Contract;
  w: W;
  close: () => void;
  onRecord: (id: string) => Promise<void>;
}) {
  const contacts = w.contacts.filter((c) => c.clientId === record.clientId);
  const customer = w.clients.find((c) => c.id === record.clientId);
  const [contactId, setContactId] = useState(contacts[0]?.id ?? ""),
    [templateId, setTemplateId] = useState(w.templates[0]?.id ?? ""),
    [error, setError] = useState(""),
    [copied, setCopied] = useState(false),
    [busy, setBusy] = useState(false);
  const generate = (tid: string, cid: string) =>
    renderTemplate(
      w.templates.find((t) => t.id === tid)?.body ??
        "Olá, {{contato}}! Podemos conversar sobre {{proposta}}?",
      {
        contato: contacts.find((c) => c.id === cid)?.name ?? "tudo bem",
        cliente: customer?.name ?? "",
        proposta: record.title,
        valor: money(record.valueCents),
        empresa: w.tenant.name,
      },
    );
  const [message, setMessage] = useState(() =>
    generate(w.templates[0]?.id ?? "", contacts[0]?.id ?? ""),
  );
  const c = contacts.find((c) => c.id === contactId);
  let href = "";
  try {
    if (c?.phone && !w.tenant.demo && message.trim())
      href = whatsappLink(c.phone, message);
  } catch {}
  return (
    <div className="form-grid">
      <p className="muted">
        {customer?.name} · {record.title}
      </p>
      <label>
        Contato
        <select
          value={contactId}
          onChange={(e) => {
            setContactId(e.target.value);
            setMessage(generate(templateId, e.target.value));
          }}
        >
          <option value="">Sem contato</option>
          {contacts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.phone ? " · " + c.phone : ""}
            </option>
          ))}
        </select>
      </label>
      <label>
        Modelo
        <select
          value={templateId}
          onChange={(e) => {
            setTemplateId(e.target.value);
            setMessage(generate(e.target.value, contactId));
          }}
        >
          <option value="">Mensagem livre</option>
          {w.templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        Mensagem
        <textarea
          rows={6}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={1800}
        />
      </label>
      <p className="muted">
        {w.tenant.demo
          ? "Demonstração: telefones fictícios não são enviados ao WhatsApp."
          : href
            ? "Revise a mensagem. O WhatsApp abrirá em nova aba; você decide se deseja enviar."
            : "Cadastre um telefone válido para abrir o WhatsApp."}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button
          className="btn btn-outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(message);
              setCopied(true);
            } catch {
              setError(
                "Não foi possível copiar. Selecione o texto manualmente.",
              );
            }
          }}
        >
          {copied ? "Copiado!" : "Copiar mensagem"}
        </button>
        {href && (
          <a
            className="btn btn-primary"
            href={href}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir WhatsApp <ArrowUpRight size={16} />
          </a>
        )}
      </div>
      {"stage" in record && (
        <button
          className="btn btn-outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onRecord(record.id);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Já falei com o cliente · registrar contato
        </button>
      )}
      <button className="btn btn-quiet" onClick={close}>
        Fechar
      </button>
    </div>
  );
}
function ImportForm({
  kind,
  close,
  onImport,
}: {
  kind: "clients" | "proposals";
  close: () => void;
  onImport: (kind: "clients" | "proposals", data: string) => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const example =
    kind === "clients"
      ? "nome,bairro,segmento,observacoes\nEmpresa Exemplo,Centro,Facilities,"
      : "cliente,titulo,valor,etapa,observacoes\nEmpresa Exemplo,Manutenção,12000.00,Enviada,";
  return (
    <form
      className="form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!file) {
          setError("Selecione um arquivo CSV ou XLSX.");
          return;
        }
        if (
          file.size >
          (file.name.toLowerCase().endsWith(".xlsx") ? 1000000 : 250000)
        ) {
          setError("Limite: CSV 250 KB ou XLSX 1 MB.");
          return;
        }
        setBusy(true);
        setError("");
        try {
          let csv: string;
          if (file.name.toLowerCase().endsWith(".xlsx")) {
            const { readSheet } = await import("read-excel-file/browser");
            const rows = await readSheet(file, 1);
            if (rows.length > 501 || rows.some((r) => r.length > 15))
              throw new Error("Limite de 500 registros e 15 colunas.");
            const { default: Papa } = await import("papaparse");
            csv = Papa.unparse(
              rows.map((r) =>
                r.map((v) =>
                  v == null
                    ? ""
                    : v instanceof Date
                      ? v.toISOString()
                      : String(v),
                ),
              ),
            );
          } else csv = await file.text();
          if (csv.length > 250000)
            throw new Error("A planilha convertida ultrapassa 250 KB.");
          await onImport(kind, csv);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>
        Importe até 500 registros por vez. Nomes existentes são atualizados.
        Para propostas, importe os clientes primeiro.
      </p>
      <button
        type="button"
        className="btn btn-outline"
        onClick={() =>
          download("modelo-" + kind + ".csv", example, "text/csv;charset=utf-8")
        }
      >
        <Download size={16} /> Baixar modelo CSV
      </button>
      <label>
        Arquivo CSV ou XLSX
        <input
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          required
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </label>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button className="btn btn-outline" type="button" onClick={close}>
          Cancelar
        </button>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Importando…" : "Importar"}
        </button>
      </div>
    </form>
  );
}
