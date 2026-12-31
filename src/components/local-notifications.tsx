"use client";
import { useState, useEffect, useRef } from "react";
export function LocalNotifications({
  count,
  visible,
}: {
  count: number;
  visible: boolean;
}) {
  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported" | null
  >(null);
  const [active, setActive] = useState(false),
    [message, setMessage] = useState("");
  const last = useRef(count);
  useEffect(() => {
    const update = () => {
      setPermission(
        "Notification" in window ? Notification.permission : "unsupported",
      );
      setActive(localStorage.getItem("retomio-local-notifications") === "on");
    };
    window.addEventListener("retomio-local-notifications", update);
    Promise.resolve().then(update);
    return () =>
      window.removeEventListener("retomio-local-notifications", update);
  }, []);
  useEffect(() => {
    const previous = last.current;
    last.current = count;
    if (
      !active ||
      permission !== "granted" ||
      count <= previous ||
      !("Notification" in window)
    )
      return;
    try {
      new Notification("Retomio", {
        body: "Há novas prioridades no seu CRM. Abra o Retomio para revisar.",
        icon: "/brand/icon-192.png",
        tag: "retomio-priority",
      });
    } catch {
      /* Some mobile browsers require push; in-app alerts remain available. */
    }
  }, [count, permission, active]);
  if (!visible) return null;
  return (
    <section className="panel panel-padding settings-block">
      <div>
        <h2>Notificações locais</h2>
        <p>
          Alertas sem dados de clientes, somente enquanto este navegador estiver
          com o Retomio aberto. Não são notificações push.
        </p>
        {message && <small role="status">{message}</small>}
      </div>
      {permission === "unsupported" ? (
        <small>Indisponível neste navegador.</small>
      ) : (
        permission !== null && (
          <button
            className="btn btn-outline"
            onClick={async () => {
              if (active) {
                localStorage.removeItem("retomio-local-notifications");
                setActive(false);
                setMessage("Notificações locais desativadas.");
                return;
              }
              try {
                const result = await Notification.requestPermission();
                setPermission(result);
                if (result === "granted") {
                  localStorage.setItem("retomio-local-notifications", "on");
                  setActive(true);
                  setMessage("Notificações locais ativadas.");
                } else
                  setMessage(
                    "Permissão não concedida. Você pode revisar a configuração do navegador.",
                  );
              } catch {
                setMessage(
                  "O navegador não permite notificações neste contexto.",
                );
              }
            }}
          >
            {active
              ? "Desativar notificações locais"
              : "Ativar notificações locais"}
          </button>
        )
      )}
    </section>
  );
}
