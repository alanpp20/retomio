"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Brand } from "./brand";
import { api, download } from "@/lib/client-api";
type Status = {
  verified: boolean;
  emailConfigured: boolean;
  twoFactor: boolean;
  twoFactorConfigured: boolean;
  sessions: number;
};
export function AccountSecurity() {
  const [status, setStatus] = useState<Status | null>(null),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(
      null,
    ),
    [codes, setCodes] = useState<string[]>([]);
  const refresh = async () => setStatus(await api<Status>("account.status"));
  useEffect(() => {
    let active = true;
    api<Status>("account.status")
      .then((x) => {
        if (active) setStatus(x);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  const run = async (task: () => Promise<void>) => {
    setMessage("");
    setError("");
    setBusy(true);
    try {
      await task();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="panel panel-padding account-security">
      <h2>Segurança da conta</h2>
      {!status && !error && <p role="status">Carregando configurações…</p>}
      {status && (
        <>
          <div className="simple-line">
            <div>
              <strong>Verificação de e-mail</strong>
              <small>
                {status.verified
                  ? "Verificado"
                  : status.emailConfigured
                    ? "Ainda não verificado"
                    : "Envio por e-mail ainda não configurado"}
              </small>
            </div>
            {!status.verified && status.emailConfigured && (
              <button
                className="btn btn-outline"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await api("account.verify");
                    setMessage(
                      "Solicitação enviada. Confira sua caixa de entrada.",
                    );
                  })
                }
              >
                Enviar confirmação
              </button>
            )}
          </div>
          <div className="simple-line">
            <div>
              <strong>Sessões ativas</strong>
              <small>{status.sessions} sessão(ões), incluindo esta.</small>
            </div>
            <button
              className="btn btn-outline"
              disabled={busy || status.sessions <= 1}
              onClick={() =>
                void run(async () => {
                  await api("account.revokeOthers");
                  setMessage("Outras sessões encerradas.");
                })
              }
            >
              Encerrar outras sessões
            </button>
          </div>
          <h3>Autenticador de dois fatores</h3>
          {!status.twoFactor && !status.twoFactorConfigured ? (
            <p className="muted">
              A configuração precisa da chave de criptografia no servidor.
            </p>
          ) : (
            <>
              <p className="muted">
                {status.twoFactor
                  ? "Ativado. Use o código do seu autenticador ao entrar."
                  : "Proteja o acesso com códigos temporários de um aplicativo autenticador."}
              </p>
              {setup && (
                <div className="panel panel-padding">
                  <p>
                    Adicione uma conta manualmente no aplicativo autenticador:
                    baseada em tempo, 6 dígitos, SHA-1, 30 segundos.
                  </p>
                  <label>
                    Chave secreta
                    <input
                      readOnly
                      value={setup.secret}
                      aria-label="Chave secreta do autenticador"
                    />
                  </label>
                  <p className="muted">
                    Não compartilhe a chave. Confirme com o primeiro código para
                    ativar.
                  </p>
                </div>
              )}
              <form
                className="form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = Object.fromEntries(
                    new FormData(e.currentTarget),
                  );
                  void run(async () => {
                    if (status.twoFactor) {
                      await api("account.totpDisable", data);
                      setSetup(null);
                      setCodes([]);
                      setMessage("Autenticador desativado.");
                    } else if (setup) {
                      const result = await api<{ codes: string[] }>(
                        "account.totpEnable",
                        data,
                      );
                      setCodes(result.codes);
                      setSetup(null);
                      setMessage(
                        "Autenticador ativado. Guarde os códigos de recuperação.",
                      );
                    } else {
                      setSetup(await api("account.totpStart", data));
                    }
                  });
                }}
              >
                <label>
                  Senha atual
                  <input
                    name="current"
                    type="password"
                    autoComplete="current-password"
                    required
                    maxLength={128}
                  />
                </label>
                {(setup || status.twoFactor) && (
                  <label>
                    Código do autenticador
                    {status.twoFactor ? " ou de recuperação" : ""}
                    <input
                      name="otp"
                      autoComplete="one-time-code"
                      required
                      maxLength={16}
                    />
                  </label>
                )}
                <button className="btn btn-outline" disabled={busy}>
                  {status.twoFactor
                    ? "Desativar autenticador"
                    : setup
                      ? "Confirmar ativação"
                      : "Configurar autenticador"}
                </button>
              </form>
            </>
          )}
        </>
      )}
      {codes.length > 0 && (
        <div className="panel panel-padding">
          <h3>Códigos de recuperação — exibidos uma única vez</h3>
          <ul className="recovery-codes">
            {codes.map((c) => (
              <li key={c}>
                <code>{c}</code>
              </li>
            ))}
          </ul>
          <button
            className="btn btn-outline"
            onClick={() =>
              download("retomio-codigos.txt", codes.join("\n"), "text/plain")
            }
          >
            Baixar códigos de recuperação
          </button>
        </div>
      )}
      {message && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
function subscribeHash(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}
export function RecoveryForm() {
  const hash = useSyncExternalStore(
    subscribeHash,
    () => location.hash,
    () => "",
  );
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const params = new URLSearchParams(hash.slice(1));
  const reset = params.get("reset"),
    verify = params.get("verify");
  return (
    <main id="conteudo" className="account-recovery">
      <div className="auth-form">
        <Brand />
        <h1>
          {reset
            ? "Redefinir senha"
            : verify
              ? "Confirmar e-mail"
              : "Recuperar acesso"}
        </h1>
        {!message && (
          <form
            className="form-grid"
            onSubmit={async (e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              setBusy(true);
              setError("");
              try {
                if (reset) {
                  await api("auth.reset", {
                    token: reset,
                    newPassword: data.newPassword,
                  });
                  setMessage("Senha alterada. Entre novamente.");
                } else if (verify) {
                  await api("auth.verifyEmail", { token: verify });
                  setMessage("E-mail confirmado.");
                } else {
                  await api("auth.recover", data);
                  setMessage(
                    "Se o endereço estiver cadastrado e puder receber mensagens, você receberá um link.",
                  );
                }
                // Strip sensitive fragment from history after completion.
                if (reset || verify)
                  history.replaceState(null, "", location.pathname);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {reset ? (
              <label>
                Nova senha
                <input
                  name="newPassword"
                  type="password"
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </label>
            ) : verify ? (
              <p>Confirme a verificação da conta solicitada.</p>
            ) : (
              <label>
                E-mail
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>
            )}
            <button className="btn btn-primary" disabled={busy}>
              {busy
                ? "Aguarde…"
                : reset
                  ? "Redefinir senha"
                  : verify
                    ? "Confirmar e-mail"
                    : "Enviar link de recuperação"}
            </button>
          </form>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {message && <p role="status">{message}</p>}
        <Link className="text-link" href="/entrar">
          Voltar para entrar
        </Link>
      </div>
    </main>
  );
}
