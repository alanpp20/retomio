"use client";
import { useState } from "react";
import { api } from "@/lib/client-api";
import {
  ArrowRight,
  CalendarDays,
  Clock,
  MessageSquareText,
  Copy,
  Download,
  Sparkles,
  SlidersHorizontal,
} from "lucide-react";
import {
  money,
  daysBetween,
  STAGE_NAMES,
  STAGES,
  isOpen,
  isStale,
  dateLabel,
} from "@/lib/domain";
import {
  metrics,
  scoreOpportunity,
  renewalDue,
  weeklySummary,
  lastClientActivity,
  identifyObjections,
  suggestedMessage,
} from "@/lib/intelligence";
import type { Json, Workspace } from "@/lib/workspace";
import { Empty, Header } from "./ui";
import { download } from "@/lib/client-api";
type W = Json<Workspace>;
type P = W["proposals"][number];
type C = W["contracts"][number];
export function CommercialDashboard({
  w,
  follow,
  renew,
  navigate,
}: {
  w: W;
  follow: (p: P | C) => void;
  renew: (c: C) => void;
  navigate: (s: string) => void;
}) {
  const [period, setPeriod] = useState(0),
    [seller, setSeller] = useState("all"),
    [segment, setSegment] = useState("all"),
    [customer, setCustomer] = useState("all");
  const now = new Date();
  const names = new Map(w.clients.map((c) => [c.id, c]));
  const match = (p: { clientId: string; assignedToId?: string | null }) =>
    (seller === "all" ||
      (seller === "unassigned"
        ? !p.assignedToId
        : p.assignedToId === seller)) &&
    (customer === "all" || p.clientId === customer) &&
    (segment === "all" || names.get(p.clientId)?.segment === segment);
  const proposals = w.proposals.filter(match),
    contracts = w.contracts.filter(match);
  const m = metrics(proposals, contracts, period, now);
  const stat = [
    [
      "Receita potencial",
      money(m.potential),
      m.openCount + " propostas abertas · criação no período",
    ],
    [
      "Receita fechada",
      money(m.closed),
      m.closedCount + " negócios ganhos · fechamento no período",
    ],
    [
      "Receita recuperada",
      money(m.recovered),
      "Ganhos com retomada registrada desde a atualização",
    ],
    [
      "Receita recorrente mensal",
      money(m.mrr),
      m.mrrCount + " contratos ativos com mensalidade declarada · hoje",
    ],
    [
      "Propostas sem resposta",
      String(m.stale),
      "Sem retorno por 7 dias ou retorno vencido",
    ],
    [
      "Contratos a renovar",
      String(m.expiring),
      "Prazo configurado · hoje, incluindo vencidos",
    ],
    [
      "Taxa de conversão",
      m.conversion === null
        ? "—"
        : m.conversion.toFixed(1).replace(".", ",") + "%",
      "Ganhos ÷ (ganhos + perdas) fechados no período",
    ],
    [
      "Ticket médio",
      m.ticket === null ? "—" : money(m.ticket),
      "Valor médio dos negócios ganhos no período",
    ],
    [
      "Tempo médio de fechamento",
      m.cycle === null ? "—" : m.cycle.toFixed(1).replace(".", ",") + " dias",
      "Dias entre criação e ganho no período",
    ],
  ];
  const priorities = [
    ...proposals
      .filter((p) => isStale(p, now))
      .map((p) => ({
        id: p.id,
        record: p,
        client: names.get(p.clientId)?.name ?? "Cliente",
        value: p.valueCents,
        days: Math.max(0, -daysBetween(p.lastContactAt, now)),
        reason:
          p.nextContactAt && daysBetween(p.nextContactAt, now) <= 0
            ? "Retorno agendado vencido"
            : "Proposta sem resposta",
        next: scoreOpportunity(p, now).next,
        score: scoreOpportunity(p, now).score,
      })),
    ...contracts
      .filter((c) => renewalDue(c, now))
      .map((c) => ({
        id: c.id,
        record: c,
        client: names.get(c.clientId)?.name ?? "Cliente",
        value: c.valueCents,
        days: null,
        reason:
          daysBetween(c.endAt, now) < 0
            ? "Contrato vencido"
            : "Renovação em " + daysBetween(c.endAt, now) + " dias",
        next: "Revisar condições e marcar renovação",
        score: 100 - Math.max(0, daysBetween(c.endAt, now)),
      })),
  ]
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
  const pipeline = STAGES.map((s) => ({
    s,
    n: proposals
      .filter(
        (p) =>
          p.stage === s &&
          (period === 0 || daysBetween(p.createdAt, now) >= -period),
      )
      .reduce((a, p) => a + p.valueCents, 0),
  }));
  const max = Math.max(1, ...pipeline.map((p) => p.n));
  return (
    <>
      <div className="dashboard-filters" aria-label="Filtros comerciais">
        <SlidersHorizontal size={18} />
        <label>
          Período
          <select
            value={period}
            onChange={(e) => setPeriod(Number(e.target.value))}
          >
            <option value={0}>Todo o histórico</option>
            <option value={7}>Últimos 7 dias</option>
            <option value={30}>Últimos 30 dias</option>
            <option value={90}>Últimos 90 dias</option>
          </select>
        </label>
        <label>
          Responsável
          <select value={seller} onChange={(e) => setSeller(e.target.value)}>
            <option value="all">Todos</option>
            <option value="unassigned">Sem responsável</option>
            {w.members.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Segmento
          <select value={segment} onChange={(e) => setSegment(e.target.value)}>
            <option value="all">Todos</option>
            {[...new Set(w.clients.map((c) => c.segment).filter(Boolean))]
              .sort()
              .map((s) => (
                <option key={s}>{s}</option>
              ))}
          </select>
        </label>
        <label>
          Cliente
          <select
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
          >
            <option value="all">Todos</option>
            {w.clients.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="decision-metrics" aria-live="polite">
        {stat.map(([label, value, note], i) => (
          <article
            className={i < 3 ? "decision-metric prominent" : "decision-metric"}
            key={label}
          >
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{note}</small>
          </article>
        ))}
      </div>
      <section className="panel priority-hub">
        <div className="panel-head">
          <div>
            <h2>Prioridades de hoje</h2>
            <p>
              Ordenadas por urgência operacional e pontuação. Não são previsões.
            </p>
          </div>
          <button className="text-btn" onClick={() => navigate("alerts")}>
            Ver pendências <ArrowRight size={16} />
          </button>
        </div>
        {priorities.length ? (
          priorities.map((p) => (
            <article className="priority-action-row" key={p.id}>
              <div>
                <strong>{p.client}</strong>
                <small>{p.record.title}</small>
              </div>
              <div>
                <strong>{money(p.value)}</strong>
                <small>
                  {p.days === null
                    ? "Prazo de contrato"
                    : p.days + " dias sem contato"}
                </small>
              </div>
              <div>
                <span>{p.reason}</span>
                <small>{p.next}</small>
              </div>
              <div className="priority-actions">
                <button
                  className="btn btn-small btn-primary"
                  onClick={() => follow(p.record)}
                >
                  <MessageSquareText size={15} /> Contato
                </button>
                {!("stage" in p.record) && (
                  <button
                    className="btn btn-small btn-outline"
                    onClick={() => renew(p.record as C)}
                  >
                    Renovar
                  </button>
                )}
              </div>
            </article>
          ))
        ) : (
          <Empty text="Nenhuma prioridade nos clientes selecionados." />
        )}
      </section>
      <section className="panel pipeline-panel">
        <div className="panel-head">
          <div>
            <h2>Pipeline comercial</h2>
            <p>
              Valor das propostas criadas no período selecionado, por etapa
              atual.
            </p>
          </div>
          <button className="text-btn" onClick={() => navigate("deals")}>
            Abrir negociações <ArrowRight size={16} />
          </button>
        </div>
        <div className="pipeline-bars">
          {pipeline.map(({ s, n }) => (
            <div className="pipeline-row" key={s}>
              <span>{STAGE_NAMES[s]}</span>
              <div className="bar-track">
                <i
                  className={"bar-fill bar-" + s.toLowerCase()}
                  style={{ width: (n / max) * 100 + "%" }}
                />
              </div>
              <strong>{money(n)}</strong>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
export function IntelligencePanel({
  w,
  follow,
  canUseAI = false,
}: {
  w: W;
  follow: (p: P | C) => void;
  canUseAI?: boolean;
}) {
  const now = new Date(),
    cs = new Map(w.clients.map((c) => [c.id, c.name]));
  const scored = w.proposals
    .filter((p) => isOpen(p.stage))
    .map((p) => ({ p, ...scoreOpportunity(p, now) }))
    .sort((a, b) => b.score - a.score);
  const inactive = w.clients
    .map((c) => ({ c, last: lastClientActivity(c, w.proposals, w.contracts) }))
    .filter((x) => -daysBetween(x.last, now) >= 60)
    .sort((a, b) => +a.last - +b.last);
  const [copied, setCopied] = useState("");
  const [aiConsent, setAIConsent] = useState(false),
    [aiBusy, setAIBusy] = useState(false),
    [aiText, setAIText] = useState(""),
    [aiError, setAIError] = useState("");

  const summary = weeklySummary(w.proposals, w.contracts, now);
  return (
    <>
      <Header
        title="Retomio Intelligence"
        description="Priorize com regras transparentes. A pontuação é uma classificação operacional, não uma probabilidade de venda."
        actions={
          <button
            className="btn btn-outline"
            onClick={() =>
              download(
                "retomio-relatorio-semanal.txt",
                summary,
                "text/plain;charset=utf-8",
              )
            }
          >
            <Download size={17} /> Relatório semanal
          </button>
        }
      />
      <section className="panel intelligence-summary">
        <Sparkles size={24} />
        <div>
          <h2>Resumo dos últimos 7 dias</h2>
          <p>{summary}</p>
        </div>
      </section>
      {w.aiEnabled && canUseAI && (
        <section className="panel panel-padding">
          <h2>Análise complementar com IA externa</h2>
          <p>
            Envia somente indicadores agregados da semana ao provedor, sem
            nomes, notas ou contatos. O resultado deve ser revisado; pode conter
            erros. Uso sujeito a cobrança da API.
          </p>
          <label className="checkbox-line">
            <input
              type="checkbox"
              checked={aiConsent}
              onChange={(e) => setAIConsent(e.target.checked)}
            />{" "}
            Autorizo este envio de indicadores agregados.
          </label>
          <button
            className="btn btn-outline"
            disabled={!aiConsent || aiBusy}
            onClick={async () => {
              setAIBusy(true);
              setAIError("");
              try {
                const result = await api<{ text: string }>(
                  "intelligence.aiSummary",
                  { consent: true },
                );
                setAIText(result.text);
                setAIConsent(false);
              } catch (e) {
                setAIError((e as Error).message);
              } finally {
                setAIBusy(false);
              }
            }}
          >
            {aiBusy ? "Consultando…" : "Gerar análise complementar"}
          </button>
          {aiText && (
            <p className="ai-output" role="status">
              {aiText}
            </p>
          )}
          {aiError && (
            <p role="alert" className="error">
              {aiError}
            </p>
          )}
        </section>
      )}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Oportunidades classificadas</h2>
            <p>
              Base +10; inatividade até +30; etapa até +25; retorno vencido +25;
              valor até +10.
            </p>
          </div>
        </div>
        {scored.length ? (
          scored.map(({ p, score, reasons, next }) => (
            <article className="intelligence-row" key={p.id}>
              <div className="score">
                <strong>{score}</strong>
                <span>/100</span>
                <div className="score-track">
                  <i style={{ width: score + "%" }} />
                </div>
              </div>
              <div>
                <h3>{p.title}</h3>
                <p>
                  {cs.get(p.clientId)} · {money(p.valueCents)}
                </p>
                <small>{reasons.join(" · ")}</small>
                <p>
                  <strong>Próxima ação:</strong> {next}
                </p>
                {identifyObjections(p.notes).length > 0 && (
                  <p className="muted">
                    Menções nas observações (revisar contexto):{" "}
                    {identifyObjections(p.notes).join(", ")}
                  </p>
                )}
              </div>
              <div className="priority-actions">
                <button
                  className="btn btn-outline btn-small"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        suggestedMessage(
                          p,
                          cs.get(p.clientId) ?? "sua empresa",
                        ),
                      );
                      setCopied(p.id);
                    } catch {
                      setCopied("erro");
                    }
                  }}
                >
                  <Copy size={15} />
                  {copied === p.id ? "Copiada" : "Mensagem"}
                </button>
                <button
                  className="btn btn-primary btn-small"
                  onClick={() => follow(p)}
                >
                  Preparar contato
                </button>
              </div>
            </article>
          ))
        ) : (
          <Empty text="Cadastre propostas para receber recomendações." />
        )}
        {copied === "erro" && (
          <p role="alert" className="error">
            Não foi possível copiar. Use Preparar contato.
          </p>
        )}
      </section>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Clientes inativos</h2>
              <p>60 dias desde a última atividade registrada.</p>
            </div>
            <Clock size={20} />
          </div>
          {inactive.length ? (
            inactive.slice(0, 30).map(({ c, last }) => (
              <div className="simple-line" key={c.id}>
                <strong>{c.name}</strong>
                <span>
                  {-daysBetween(last, now)} dias · {dateLabel(last)}
                </span>
              </div>
            ))
          ) : (
            <Empty text="Nenhum cliente inativo identificado." />
          )}
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Renovações recomendadas</h2>
              <p>Contratos ativos dentro do prazo de lembrete.</p>
            </div>
            <CalendarDays size={20} />
          </div>
          {w.contracts
            .filter((c) => renewalDue(c, now))
            .map((c) => (
              <div className="simple-line" key={c.id}>
                <div>
                  <strong>{c.title}</strong>
                  <small>
                    {cs.get(c.clientId)} · {dateLabel(c.endAt)}
                  </small>
                </div>
                <button
                  className="btn btn-outline btn-small"
                  onClick={() => follow(c)}
                >
                  Contato
                </button>
              </div>
            ))}
          {!w.contracts.some((c) => renewalDue(c, now)) && (
            <Empty text="Nenhuma renovação pendente." />
          )}
        </section>
      </div>
      <p className="muted">
        Análise determinística executada sobre dados da sua empresa. Nenhuma API
        de inteligência artificial é utilizada nesta classificação.
      </p>
    </>
  );
}
