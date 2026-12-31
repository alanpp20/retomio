"use client";
import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Kanban,
  ShieldCheck,
  Users,
  Sparkles,
  Workflow,
} from "lucide-react";
import { Brand } from "./brand";
import { Modal } from "./ui";
import { ThemeToggle } from "./theme";
import { api, freshNavigate } from "@/lib/client-api";
import { SECTORS, money } from "@/lib/domain";
import { commercialPlans } from "@/lib/plans";

export function Landing() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [lead, setLead] = useState(false),
    [sent, setSent] = useState(false);
  const [quantity, setQuantity] = useState(15),
    [ticket, setTicket] = useState(3500),
    [rate, setRate] = useState(15);
  const base = Math.round(quantity * ticket * 100),
    recovered = Math.round((base * rate) / 100);
  async function demo() {
    setBusy(true);
    setError("");
    try {
      await api("demo.start");
      freshNavigate("/app");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="site-width nav-inner">
          <Link href="/" aria-label="Retomio, início">
            <Brand />
          </Link>
          <nav aria-label="Navegação principal">
            <a href="#solucao">Produto</a>
            <a href="#calculadora">Calculadora</a>
            <a href="#preco">Planos</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="nav-actions">
            <ThemeToggle />
            <Link href="/entrar" className="btn btn-quiet">
              Entrar
            </Link>
            <button
              className="btn btn-primary desktop-cta"
              onClick={() => setLead(true)}
            >
              Solicitar demo <ArrowUpRight size={16} />
            </button>
          </div>
        </div>
      </header>
      <main id="conteudo">
        <section className="hero site-width">
          <div className="hero-copy">
            <p className="eyebrow">
              Cada oportunidade merece uma segunda chance.
            </p>
            <h1>
              Sua empresa já conquistou essas oportunidades.{" "}
              <em>Agora é hora de retomá-las.</em>
            </h1>
            <p>
              Recupere propostas esquecidas, acompanhe negociações e renove
              contratos antes que seus clientes desapareçam.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-primary btn-large" href="/cadastro">
                Experimentar gratuitamente <ArrowRight size={18} />
              </Link>
              <button
                className="btn btn-outline btn-large"
                disabled={busy}
                onClick={demo}
              >
                {busy ? "Preparando…" : "Explorar demonstração"}
              </button>
            </div>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <div className="hero-note">
              <Check size={16} /> 14 dias de avaliação · Sem cartão de crédito
            </div>
          </div>
          <div
            className="preview-wrap"
            aria-label="Prévia ilustrativa do painel"
          >
            <div className="preview-top">
              <Brand />
              <span>Prévia ilustrativa</span>
              <span className="preview-status">Visão geral</span>
            </div>
            <div className="visual-dashboard">
              <div className="preview-heading">
                <div>
                  <small>Carteira comercial</small>
                  <h2>Oportunidades em aberto</h2>
                </div>
                <span className="preview-chip">Exemplo</span>
              </div>
              <div className="preview-finance">
                <div>
                  <small>Receita potencial</small>
                  <strong>R$ 84.000</strong>
                  <span>Valores ilustrativos</span>
                </div>
                <div>
                  <small>Contratos a vencer</small>
                  <strong>03</strong>
                  <span>Próximos 30 dias</span>
                </div>
              </div>
              <div className="preview-pipeline">
                <div>
                  <span>Em negociação</span>
                  <b>R$ 42 mil</b>
                </div>
                <div className="visual-bar">
                  <i style={{ width: "72%" }} />
                </div>
                <div>
                  <span>Propostas enviadas</span>
                  <b>R$ 30 mil</b>
                </div>
                <div className="visual-bar">
                  <i style={{ width: "51%" }} />
                </div>
                <div>
                  <span>Novas propostas</span>
                  <b>R$ 12 mil</b>
                </div>
                <div className="visual-bar">
                  <i style={{ width: "24%" }} />
                </div>
              </div>
              <div className="preview-table">
                <div>
                  <strong>Prioridades de hoje</strong>
                  <span>Exemplo</span>
                </div>
                {[
                  ["Cliente A", "Proposta sem resposta", "12 dias"],
                  ["Cliente B", "Negociação parada", "9 dias"],
                  ["Cliente C", "Renovação próxima", "8 dias"],
                ].map(([n, s, d]) => (
                  <div key={n}>
                    <span>
                      <b>{n}</b>
                      <small>{s}</small>
                    </span>
                    <span className="preview-chip">{d}</span>
                    <ArrowUpRight size={15} />
                  </div>
                ))}
              </div>
              <button
                className="btn btn-quiet preview-open"
                disabled={busy}
                onClick={demo}
              >
                Abrir painel interativo <ArrowRight size={16} />
              </button>
            </div>
          </div>
        </section>
        <section className="segment-section site-width" id="setores">
          <div className="section-intro">
            <h2>Feito para operações de serviços.</h2>
            <p>
              Relacionamento comercial que continua depois do primeiro
              orçamento.
            </p>
          </div>
          <div className="segment-list">
            {[
              [
                "Climatização",
                "Retome orçamentos de PMOC e serviços recorrentes.",
              ],
              [
                "Manutenção predial",
                "Organize propostas e antecipe visitas e contratos.",
              ],
              ["Elevadores", "Acompanhe renovações e manutenções programadas."],
              ["Facilities", "Centralize contratos, clientes e responsáveis."],
            ].map(([title, desc]) => (
              <article key={title}>
                <h3>{title}</h3>
                <p>{desc}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="site-width solution" id="solucao">
          <div className="section-intro">
            <h2>Do primeiro contato à próxima renovação.</h2>
            <p>
              O essencial para decidir o que fazer agora, sem perder seu
              histórico.
            </p>
          </div>
          <div className="solution-lines">
            {[
              {
                icon: Users,
                title: "Uma carteira organizada",
                description:
                  "Clientes, contatos, histórico, campos e importação de planilhas.",
              },
              {
                icon: Kanban,
                title: "Negociações que avançam",
                description:
                  "Kanban, prioridades, próximos contatos e versões de propostas.",
              },
              {
                icon: CalendarDays,
                title: "Renovações planejadas",
                description:
                  "Vencimentos, compromissos e lembretes configuráveis.",
              },
              {
                icon: Sparkles,
                title: "Retomio Intelligence",
                description:
                  "Pontuação transparente, sem previsões garantidas.",
              },
              {
                icon: Workflow,
                title: "Fluxos de acompanhamento",
                description:
                  "Regras de gatilho, fila de revisão e registro de execução.",
              },
            ].map((x) => (
              <article key={x.title}>
                <x.icon size={23} />
                <div>
                  <h3>{x.title}</h3>
                  <p>{x.description}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section id="calculadora" className="calculator-section">
          <div className="site-width calculator-grid">
            <div className="section-intro">
              <h2>Quanto está parado na sua carteira?</h2>
              <p>
                Calcule a receita potencial de oportunidades esquecidas. Escolha
                seus próprios números e teste cenários, sem promessa de
                conversão.
              </p>
            </div>
            <div className="calculator">
              <div className="calculator-inputs">
                <label>
                  Propostas paradas
                  <input
                    type="number"
                    min="0"
                    max="10000"
                    value={quantity}
                    onChange={(e) =>
                      setQuantity(
                        Math.max(
                          0,
                          Math.min(10000, Number(e.target.value) || 0),
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  Ticket médio (R$)
                  <input
                    type="number"
                    min="0"
                    max="1000000"
                    step="100"
                    value={ticket}
                    onChange={(e) =>
                      setTicket(
                        Math.max(
                          0,
                          Math.min(1000000, Number(e.target.value) || 0),
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  Hipótese de recuperação <strong>{rate}%</strong>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={rate}
                    onChange={(e) => setRate(Number(e.target.value))}
                  />
                </label>
              </div>
              <div className="calculation" aria-live="polite">
                <span>Carteira potencial</span>
                <strong>{money(base)}</strong>
                <span>Recuperação no cenário escolhido</span>
                <strong className="calc-recovered">{money(recovered)}</strong>
                <small>Simulação matemática, não previsão de resultado.</small>
              </div>
            </div>
          </div>
        </section>
        <section id="preco" className="site-width plans-section">
          <div className="section-intro">
            <h2>Escolha o plano para sua operação.</h2>
            <p>
              14 dias para avaliar o sistema. Contratação e condições anuais sob
              confirmação; nenhum débito automático ao criar a conta.
            </p>
          </div>
          <div className="plan-grid">
            {commercialPlans.map((p) => (
              <article className="plan-card" key={p.code}>
                <h3>{p.name}</h3>
                <p>{p.description}</p>
                <div className="plan-price">
                  {p.monthlyCents === null
                    ? "Sob consulta"
                    : money(p.monthlyCents)}
                  {p.monthlyCents !== null && <small>/mês</small>}
                </div>
                <ul>
                  {p.features.map((f) => (
                    <li key={f}>
                      <Check size={16} />
                      {f}
                    </li>
                  ))}
                </ul>
                {p.monthlyCents === null ? (
                  <button
                    onClick={() => setLead(true)}
                    className="btn btn-outline"
                  >
                    Conversar
                  </button>
                ) : (
                  <Link
                    className={
                      "btn " +
                      (p.code === "professional"
                        ? "btn-primary"
                        : "btn-outline")
                    }
                    href="/cadastro"
                  >
                    Experimentar <ArrowRight size={15} />
                  </Link>
                )}
              </article>
            ))}
          </div>
          <p className="muted plan-note">
            Preços de referência dos novos planos. Clientes existentes conservam
            as condições contratadas.
          </p>
        </section>
        <section id="faq" className="site-width faq-section">
          <div className="section-intro">
            <h2>Perguntas frequentes</h2>
          </div>
          <div>
            {[
              [
                "Preciso de cartão para experimentar?",
                "Não. O cadastro cria uma avaliação de 14 dias; a assinatura só é contratada mediante autorização.",
              ],
              [
                "Posso importar minha planilha?",
                "Sim. CSV e XLSX com os campos do modelo de clientes ou propostas. A importação valida os registros e sinaliza duplicidades.",
              ],
              [
                "O sistema envia mensagens sozinho?",
                "Não nesta versão. Acompanhamentos ficam numa fila interna, com consentimento e confirmação de quem usa o CRM.",
              ],
              [
                "Como funciona a inteligência?",
                "Regras determinísticas avaliam tempo sem contato, etapa, prazo e valor. A pontuação é explicável e não representa probabilidade de venda.",
              ],
              [
                "Meus dados ficam separados?",
                "Sim. A aplicação verifica a empresa e a permissão de cada operação; você pode exportar e solicitar exclusão de seus dados.",
              ],
            ].map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="site-width landing-footer">
        <Brand />
        <span>© {new Date().getFullYear()} Retomio</span>
        <Link href="/privacidade">Privacidade e dados</Link>
        <span>
          <ShieldCheck size={17} /> Dados separados por empresa
        </span>
      </footer>
      {lead && (
        <LeadDialog
          sent={sent}
          setSent={setSent}
          close={() => {
            setLead(false);
            setSent(false);
          }}
        />
      )}
    </div>
  );
}
function LeadDialog({
  sent,
  setSent,
  close,
}: {
  sent: boolean;
  setSent: (b: boolean) => void;
  close: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <Modal
      title={sent ? "Solicitação registrada" : "Solicitar demonstração"}
      close={close}
    >
      {sent ? (
        <div>
          <p>
            Obrigado! Seus dados foram registrados para o contato comercial.
          </p>
          <button className="btn btn-primary" onClick={close}>
            Concluir
          </button>
        </div>
      ) : (
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            const data = Object.fromEntries(new FormData(e.currentTarget));
            try {
              await api("demo.request", {
                ...data,
                consent: data.consent === "on",
              });
              setSent(true);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Seu nome
            <input name="name" required autoFocus maxLength={160} />
          </label>
          <label>
            Empresa
            <input name="company" required maxLength={160} />
          </label>
          <label>
            E-mail
            <input name="email" type="email" required />
          </label>
          <label>
            Telefone
            <input name="phone" type="tel" placeholder="(21) 99999-9999" />
          </label>
          <label>
            Segmento
            <select name="sector">
              {SECTORS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="check-line">
            <input type="checkbox" required name="consent" /> Autorizo o uso dos
            meus dados para retorno comercial.{" "}
            <Link href="/privacidade">Privacidade</Link>
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button disabled={busy} className="btn btn-primary">
            {busy ? "Enviando…" : "Enviar solicitação"}
          </button>
        </form>
      )}
    </Modal>
  );
}
export function AuthForm({ signup = false }: { signup?: boolean }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <main id="conteudo" className="auth-page">
      <div className="auth-side">
        <Brand light />
        <h1>Cada oportunidade merece uma segunda chance.</h1>
        <p>Propostas, negócios e contratos em um só lugar.</p>
        <div className="auth-deco">
          <CalendarDays size={40} />
          <span>Retome. Acompanhe. Renove.</span>
        </div>
      </div>
      <div className="auth-main">
        <Link href="/" className="text-link">
          ← Voltar para o site
        </Link>
        <div className="auth-form">
          <Brand />
          <h1>{signup ? "Crie sua conta" : "Bem-vindo de volta"}</h1>
          <p>
            {signup
              ? "Experimente por 14 dias, sem cartão de crédito."
              : "Entre no seu ambiente comercial."}
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await api(
                  signup ? "auth.signup" : "auth.login",
                  Object.fromEntries(new FormData(e.currentTarget)),
                );
                freshNavigate("/app");
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
            className="form-grid"
          >
            {signup && (
              <>
                <label>
                  Nome da empresa
                  <input name="company" required maxLength={160} />
                </label>
                <label>
                  Segmento
                  <select name="sector">
                    {SECTORS.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Seu nome
                  <input
                    name="name"
                    required
                    autoComplete="name"
                    maxLength={160}
                  />
                </label>
              </>
            )}
            <label>
              E-mail
              <input name="email" type="email" required autoComplete="email" />
            </label>
            <label>
              Senha
              <input
                name="password"
                type="password"
                minLength={signup ? 12 : 1}
                maxLength={128}
                required
                autoComplete={signup ? "new-password" : "current-password"}
              />
            </label>
            {!signup && (
              <details>
                <summary>Código de dois fatores (se ativado)</summary>
                <label>
                  Código do autenticador ou recuperação
                  <input
                    name="otp"
                    maxLength={16}
                    autoComplete="one-time-code"
                  />
                </label>
              </details>
            )}
            {signup && (
              <p className="muted">
                Ao criar a conta, consulte o{" "}
                <Link href="/privacidade">aviso de privacidade</Link>. Utilize
                senha de pelo menos 12 caracteres.
              </p>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button disabled={busy} className="btn btn-primary btn-large">
              {busy ? "Aguarde…" : signup ? "Criar empresa" : "Entrar"}{" "}
              <ArrowRight size={18} />
            </button>
          </form>
          {!signup && (
            <Link href="/conta" className="text-link">
              Esqueci minha senha
            </Link>
          )}
          <p>
            {signup ? "Já tem conta?" : "Ainda não tem conta?"}{" "}
            <Link href={signup ? "/entrar" : "/cadastro"} className="text-link">
              {signup ? "Entrar" : "Criar conta"}
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
