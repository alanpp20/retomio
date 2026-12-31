"use client";
import { useState } from "react";
import {
  CalendarDays,
  Check,
  Play,
  Plus,
  Edit,
  FileDown,
  History,
  X,
} from "lucide-react";
import type { Actor } from "@/lib/auth";
import type { Json, Workspace } from "@/lib/workspace";
import { api } from "@/lib/client-api";
import { dateLabel, money, STAGE_NAMES } from "@/lib/domain";
import { Header, Empty, Modal, DataForm, type Field } from "./ui";
type W = Json<Workspace>;
type Rule = W["rules"][number];
const triggers = {
  STALE: "Proposta sem resposta",
  SECOND: "Segundo acompanhamento",
  EXPIRING: "Contrato próximo ao vencimento",
  INACTIVE: "Cliente inativo",
  LOST: "Negociação perdida",
};
type Mutate = (
  action: string,
  data?: unknown,
  msg?: string,
) => Promise<unknown>;
export function AutomationPanel({
  w,
  actor,
  mutate,
}: {
  w: W;
  actor: Actor;
  mutate: Mutate;
}) {
  const [editor, setEditor] = useState<Rule | true | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const current = editor === true ? undefined : (editor ?? undefined);
  const fields: Field[] = [
    {
      name: "name",
      label: "Nome da automação",
      required: true,
      value: current?.name,
    },
    {
      name: "trigger",
      label: "Gatilho",
      options: Object.entries(triggers).map(([value, label]) => ({
        value,
        label,
      })),
      required: true,
      value: current?.trigger ?? "STALE",
    },
    {
      name: "days",
      label: "Número de dias",
      type: "number",
      value: current?.days ?? 3,
      min: "0",
      max: "365",
      required: true,
    },
    {
      name: "minValueCents",
      label: "Condição — valor mínimo (R$)",
      type: "money",
      value: (current?.minValueCents ?? 0) / 100,
      required: true,
    },
    {
      name: "action",
      label: "Ação",
      options: [
        { value: "REVIEW", label: "Criar item para aprovação manual" },
        { value: "TASK", label: "Criar tarefa pronta" },
      ],
      value: current?.action ?? "REVIEW",
      required: true,
    },
    {
      name: "businessHours",
      label: "Somente dias úteis, entre 8h e 18h (Brasília)",
      type: "checkbox",
      value: current?.businessHours ?? true,
    },
    {
      name: "requiresConsent",
      label: "Exigir contato com consentimento registrado",
      type: "checkbox",
      value: current?.requiresConsent ?? true,
    },
    {
      name: "enabled",
      label: "Regra ativa",
      type: "checkbox",
      value: current?.enabled ?? true,
    },
  ];
  async function execute(action: string, data?: unknown) {
    setBusy(true);
    setError("");
    try {
      await mutate(
        action,
        data,
        action === "automation.run"
          ? "Regras avaliadas. Confira a fila de execução."
          : "Atualizado.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Header
        title="Automações"
        description="Gatilho, condição e ação. As regras criam tarefas internas; nenhuma mensagem é disparada automaticamente."
        actions={
          actor.role === "OWNER" && (
            <>
              <button
                className="btn btn-outline"
                disabled={busy}
                onClick={() => execute("automation.run")}
              >
                <Play size={17} /> Avaliar regras
              </button>
              <button
                className="btn btn-primary"
                onClick={() => setEditor(true)}
              >
                <Plus size={17} /> Criar regra
              </button>
            </>
          )
        }
      />
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Fluxos comerciais</h2>
            <p>
              Escolha regras simples, acompanhe resultados e desative quando
              necessário.
            </p>
          </div>
        </div>
        {w.rules.length ? (
          w.rules.map((r) => (
            <article key={r.id} className="automation-row">
              <div>
                <strong>{r.name}</strong>
                <span className="muted">
                  {r.enabled ? "Ativa" : "Desativada"}
                  {r.businessHours ? " · horário comercial" : ""}
                  {r.requiresConsent ? " · consentimento" : ""}
                </span>
              </div>
              <div className="flow-block">
                <small>Gatilho</small>
                <strong>
                  {triggers[r.trigger as keyof typeof triggers]} · {r.days} dias
                </strong>
              </div>
              <div className="flow-block">
                <small>Condição</small>
                <strong>{money(r.minValueCents)} ou mais</strong>
              </div>
              <div className="flow-block">
                <small>Ação</small>
                <strong>
                  {r.action === "REVIEW" ? "Revisão manual" : "Tarefa interna"}
                </strong>
              </div>
              {actor.role === "OWNER" && (
                <button
                  className="btn btn-outline btn-small"
                  onClick={() => setEditor(r)}
                >
                  <Edit size={15} /> Editar
                </button>
              )}
            </article>
          ))
        ) : (
          <Empty text="Nenhuma automação ainda. Crie uma regra para propostas sem resposta ou contratos a vencer." />
        )}
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Histórico e fila de execução</h2>
            <p>
              Itens deduplicados por ocorrência. Aprovar uma tarefa não envia
              mensagem.
            </p>
          </div>
        </div>
        {w.runs.length ? (
          w.runs.map((r) => (
            <article key={r.id} className="simple-line automation-run">
              <div>
                <strong>{r.title}</strong>
                <small>
                  {r.detail} · {dateLabel(r.createdAt)}
                </small>
              </div>
              <div className="priority-actions">
                <span className="status">
                  {(
                    {
                      PENDING: "Aguardando aprovação",
                      READY: "Pronta",
                      DONE: "Concluída",
                      CANCELLED: "Cancelada",
                    } as Record<string, string>
                  )[r.status] ?? r.status}
                </span>
                {r.status === "PENDING" && (
                  <button
                    className="btn btn-outline btn-small"
                    disabled={busy}
                    onClick={() =>
                      execute("automation.resolve", {
                        id: r.id,
                        status: "READY",
                      })
                    }
                  >
                    Aprovar
                  </button>
                )}
                {r.status === "READY" && (
                  <button
                    className="btn btn-primary btn-small"
                    disabled={busy}
                    onClick={() =>
                      execute("automation.resolve", {
                        id: r.id,
                        status: "DONE",
                      })
                    }
                  >
                    <Check size={15} /> Concluir
                  </button>
                )}
                {["PENDING", "READY"].includes(r.status) && (
                  <button
                    className="btn btn-outline btn-small"
                    disabled={busy}
                    onClick={() =>
                      execute("automation.resolve", {
                        id: r.id,
                        status: "CANCELLED",
                      })
                    }
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </article>
          ))
        ) : (
          <Empty text="Ainda não há execuções. Avalie as regras para gerar tarefas." />
        )}
      </section>
      {editor && (
        <Modal
          title={current ? "Editar regra" : "Nova automação"}
          close={() => setEditor(null)}
        >
          <DataForm
            fields={fields}
            onSubmit={async (data) => {
              await mutate("automation.save", { ...data, id: current?.id });
              setEditor(null);
            }}
            close={() => setEditor(null)}
          />
        </Modal>
      )}
    </>
  );
}
export function AgendaPanel({ w, mutate }: { w: W; mutate: Mutate }) {
  const [adding, setAdding] = useState(false),
    [error, setError] = useState("");
  const clientName = (id: string) =>
    w.clients.find((c) => c.id === id)?.name ?? "Cliente";
  return (
    <>
      <Header
        title="Agenda"
        description="Compromissos registrados, próximos contatos e vencimentos."
        actions={
          <button
            className="btn btn-primary"
            disabled={!w.clients.length}
            onClick={() => setAdding(true)}
          >
            <Plus size={17} /> Novo compromisso
          </button>
        }
      />
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Compromissos</h2>
            <p>Ordenados por data, com conclusão manual.</p>
          </div>
          <CalendarDays size={20} />
        </div>
        {w.appointments.length ? (
          w.appointments.map((a) => (
            <div className="simple-line" key={a.id}>
              <div>
                <strong>{a.title}</strong>
                <small>
                  {clientName(a.clientId)} ·{" "}
                  {new Date(a.dueAt).toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                  })}
                </small>
                {a.notes && <p>{a.notes}</p>}
              </div>
              <div className="priority-actions">
                {a.completedAt ? (
                  <span className="status">Concluído</span>
                ) : (
                  <button
                    className="btn btn-primary btn-small"
                    onClick={async () => {
                      try {
                        await mutate("appointment.complete", { id: a.id });
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  >
                    Concluir
                  </button>
                )}
                <button
                  className="icon-btn"
                  title="Excluir compromisso"
                  aria-label={"Excluir " + a.title}
                  onClick={async () => {
                    if (!confirm("Excluir este compromisso?")) return;
                    try {
                      await mutate("appointment.delete", { id: a.id });
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>
          ))
        ) : (
          <Empty text="Nenhum compromisso registrado." />
        )}
      </section>
      <section className="panel">
        <div className="panel-head">
          <h2>Próximos contatos e vencimentos</h2>
        </div>
        {[
          ...w.proposals
            .filter(
              (p) => p.nextContactAt && p.stage !== "WON" && p.stage !== "LOST",
            )
            .map((p) => ({
              id: p.id,
              title: p.title,
              date: p.nextContactAt!,
              client: p.clientId,
              type: "Contato",
            })),
          ...w.contracts
            .filter((c) => c.status === "ACTIVE")
            .map((c) => ({
              id: c.id,
              title: c.title,
              date: c.endAt,
              client: c.clientId,
              type: "Renovação",
            })),
        ]
          .sort((a, b) => +new Date(a.date) - +new Date(b.date))
          .slice(0, 100)
          .map((x) => (
            <div className="simple-line" key={x.id}>
              <div>
                <strong>{x.title}</strong>
                <small>
                  {clientName(x.client)} · {x.type}
                </small>
              </div>
              <span>{dateLabel(x.date)}</span>
            </div>
          ))}
      </section>
      {adding && (
        <Modal title="Novo compromisso" close={() => setAdding(false)}>
          <DataForm
            fields={[
              {
                name: "clientId",
                label: "Cliente",
                options: w.clients.map((c) => ({ value: c.id, label: c.name })),
                required: true,
              },
              { name: "title", label: "Título", required: true },
              {
                name: "dueAt",
                label: "Data e hora (horário de Brasília)",
                type: "datetime-local",
                required: true,
              },
              { name: "notes", label: "Observações", type: "textarea" },
            ]}
            onSubmit={async (data) => {
              await mutate("appointment.save", {
                ...data,
                dueAt: new Date(String(data.dueAt) + ":00-03:00").toISOString(),
              });
              setAdding(false);
            }}
            close={() => setAdding(false)}
          />
        </Modal>
      )}
    </>
  );
}
export async function proposalPdf(p: W["proposals"][number], w: W) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create(),
    regular = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold),
    ink = rgb(0.06, 0.24, 0.22),
    muted = rgb(0.32, 0.4, 0.39);
  const clean = (v: string) =>
    v.normalize("NFKC").replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "?");
  let page = doc.addPage([595.28, 841.89]),
    y = 780;
  const add = (text: string, size = 12, font = regular, color = ink) => {
    const words = clean(text).split(/\s+/);
    let line = "";
    for (const word of words) {
      const next = line ? line + " " + word : word;
      if (font.widthOfTextAtSize(next, size) > 490 && line) {
        if (y < 70) {
          page = doc.addPage([595.28, 841.89]);
          y = 780;
        }
        page.drawText(line, { x: 52, y, size, font, color });
        y -= size + 8;
        line = word.slice(0, 250);
      } else line = next;
    }
    if (y < 70) {
      page = doc.addPage([595.28, 841.89]);
      y = 780;
    }
    page.drawText(line.slice(0, 250), {
      x: 52,
      y,
      size,
      font,
      color,
      maxWidth: 490,
    });
    y -= size + 12;
  };
  add(w.tenant.name, 17, bold);
  add("PROPOSTA COMERCIAL", 12, bold, muted);
  y -= 25;
  add(p.title, 26, bold);
  add(
    "Cliente: " +
      (w.clients.find((c) => c.id === p.clientId)?.name ?? "Cliente"),
  );
  add("Emissão: " + dateLabel(new Date()));
  add("Etapa: " + STAGE_NAMES[p.stage]);
  y -= 15;
  page.drawRectangle({
    x: 48,
    y: y - 52,
    width: 499,
    height: 72,
    color: rgb(0.94, 0.97, 0.96),
  });
  y -= 2;
  add("VALOR DA PROPOSTA", 11, bold, muted);
  add(money(p.valueCents), 22, bold);
  y -= 24;
  add("Observações e condições", 14, bold);
  add(p.notes || "Sem observações adicionais.");
  y -= 30;
  add(
    "Documento gerado pelo Retomio. Não constitui assinatura eletrônica.",
    10,
    regular,
    muted,
  );
  const bytes = await doc.save(),
    url = URL.createObjectURL(
      new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }),
    );
  const a = document.createElement("a");
  a.href = url;
  a.download = "proposta-" + p.id + ".pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function ClientHistory({
  w,
  id,
  mutate,
}: {
  w: W;
  id: string;
  mutate: Mutate;
}) {
  const c = w.clients.find((c) => c.id === id),
    [file, setFile] = useState<File | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  if (!c) return null;
  const p = w.proposals.filter((p) => p.clientId === id),
    contracts = w.contracts.filter((c) => c.clientId === id),
    contacts = w.contacts.filter((c) => c.clientId === id);
  const targetIds = new Set([
    id,
    ...p.map((x) => x.id),
    ...contracts.map((x) => x.id),
    ...contacts.map((x) => x.id),
  ]);
  return (
    <div className="history-content">
      <p>
        <strong>{c.name}</strong> · {c.segment || "Sem segmento"} ·{" "}
        {c.tags || "Sem etiquetas"}
      </p>
      {c.customData && <p>{c.customData}</p>}
      <h3>Propostas e versões</h3>
      {p.length ? (
        p.map((x) => (
          <div className="simple-line" key={x.id}>
            <div>
              <strong>{x.title}</strong>
              <small>
                {money(x.valueCents)} · {STAGE_NAMES[x.stage]} ·{" "}
                {w.revisions.filter((r) => r.proposalId === x.id).length}{" "}
                versões registradas
              </small>
            </div>
            <button
              className="btn btn-small btn-outline"
              onClick={() =>
                proposalPdf(x, w).catch((e) => setError(String(e)))
              }
            >
              <FileDown size={16} /> PDF
            </button>
          </div>
        ))
      ) : (
        <p className="muted">Sem propostas.</p>
      )}
      <h3>Contratos</h3>
      {contracts.map((x) => (
        <div key={x.id} className="simple-line">
          <span>{x.title}</span>
          <small>
            {dateLabel(x.endAt)} · {money(x.valueCents)}
          </small>
        </div>
      ))}
      {!contracts.length && <p className="muted">Sem contratos.</p>}
      <h3>Eventos registrados</h3>
      {w.audit
        .filter((a) => targetIds.has(a.target))
        .slice(0, 50)
        .map((a) => (
          <div key={a.id} className="simple-line">
            <History size={15} />
            <span>{a.action}</span>
            <small>{dateLabel(a.createdAt)}</small>
          </div>
        ))}
      {!w.audit.some((a) => targetIds.has(a.target)) && (
        <p className="muted">Sem eventos disponíveis.</p>
      )}
      <h3>Anexos</h3>
      {w.attachments
        .filter((a) => a.clientId === id)
        .map((a) => (
          <div key={a.id} className="simple-line">
            <span>
              {a.name} · {Math.ceil(a.size / 1024)} KB
            </span>
            <button
              className="btn btn-outline btn-small"
              onClick={async () => {
                try {
                  const d = await api<{
                    name: string;
                    mimeType: string;
                    base64: string;
                  }>("attachment.get", { id: a.id });
                  const bytes = Uint8Array.from(atob(d.base64), (x) =>
                    x.charCodeAt(0),
                  );
                  const url = URL.createObjectURL(
                    new Blob([bytes], { type: d.mimeType }),
                  );
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = d.name;
                  link.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Baixar
            </button>
            <button
              className="icon-btn"
              aria-label={"Excluir " + a.name}
              onClick={async () => {
                if (!confirm("Excluir anexo?")) return;
                try {
                  await mutate("attachment.delete", { id: a.id });
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              <X size={16} />
            </button>
          </div>
        ))}
      <form
        className="form-grid"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          if (!file) return;
          if (file.size > 200000) {
            setError("O arquivo deve ter até 200 KB.");
            return;
          }
          setBusy(true);
          setError("");
          try {
            const b = new Uint8Array(await file.arrayBuffer());
            let str = "";
            for (const n of b) str += String.fromCharCode(n);
            await mutate("attachment.add", {
              clientId: id,
              name: file.name,
              mimeType: file.type,
              base64: btoa(str),
            });
            setFile(null);
            form.reset();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Adicionar PDF, PNG ou JPEG de até 200 KB
          <input
            type="file"
            accept="application/pdf,image/png,image/jpeg"
            required
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <button className="btn btn-outline" disabled={!file || busy}>
          {busy ? "Enviando…" : "Anexar documento"}
        </button>
      </form>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function ProposalHistory({ w, id }: { w: W; id: string }) {
  return (
    <div className="history-content">
      {w.revisions
        .filter((r) => r.proposalId === id)
        .map((r) => (
          <details key={r.id}>
            <summary>
              Versão de {new Date(r.createdAt).toLocaleString("pt-BR")} ·{" "}
              {w.members.find((x) => x.id === r.actorId)?.name ?? "Equipe"}
            </summary>
            <pre>{JSON.stringify(r.snapshot, null, 2)}</pre>
          </details>
        ))}
      {!w.revisions.some((r) => r.proposalId === id) && (
        <Empty text="As versões passam a ser registradas na próxima edição." />
      )}
    </div>
  );
}
