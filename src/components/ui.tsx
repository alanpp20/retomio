"use client";
import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useRef,
  useState,
} from "react";
import { ThemeToggle } from "./theme";
import {
  X,
  Plus,
  Search,
  LogOut,
  Menu,
  LayoutDashboard,
  Users,
  KanbanSquare,
  Ellipsis,
} from "lucide-react";
import { Brand } from "./brand";
import { api, freshNavigate } from "@/lib/client-api";
import type { Actor } from "@/lib/auth";
import type { LucideIcon } from "lucide-react";
export type NavItem = {
  key: string;
  label: string;
  icon: LucideIcon;
  count?: number;
};
export function Shell({
  actor,
  company,
  nav,
  active,
  setActive,
  children,
  demo = false,
  onSearch,
  onQuick,
}: {
  actor: Actor;
  company: string;
  nav: NavItem[];
  active: string;
  setActive: (s: string) => void;
  children: React.ReactNode;
  demo?: boolean;
  onSearch?: () => void;
  onQuick?: () => void;
}) {
  const [mobile, setMobile] = useState(false),
    [error, setError] = useState("");
  async function logout() {
    try {
      await api("auth.logout");
      freshNavigate("/");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="app-shell">
      <aside className={"sidebar " + (mobile ? "is-open" : "")}>
        <div className="sidebar-brand">
          <Brand light />
          <button
            className="mobile-close icon-btn"
            onClick={() => setMobile(false)}
            aria-label="Fechar menu"
          >
            <X />
          </button>
        </div>
        <div className="company-switch">
          <span className="company-avatar">
            {company.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <strong>{company}</strong>
            <small>
              {demo
                ? "Ambiente demonstrativo"
                : actor.role === "ADMIN"
                  ? "Administração"
                  : "Ambiente da empresa"}
            </small>
          </div>
        </div>
        <div className="nav-label">ESPAÇO DE TRABALHO</div>
        <nav aria-label="Menu do painel">
          {nav.map((item) => (
            <button
              key={item.key}
              aria-current={active === item.key ? "page" : undefined}
              className={"side-link " + (item.key === active ? "selected" : "")}
              onClick={() => {
                setActive(item.key);
                setMobile(false);
              }}
            >
              <item.icon size={19} strokeWidth={1.8} />
              <span>{item.label}</span>
              {!!item.count && <span className="side-count">{item.count}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-end">
          <div className="user-line">
            <span className="avatar">
              {actor.name
                .split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("")}
            </span>
            <div>
              <strong>{actor.name}</strong>
              <small>
                {actor.role === "OWNER"
                  ? "Gestor"
                  : actor.role === "ADMIN"
                    ? "Administrador"
                    : "Equipe"}
              </small>
            </div>
            <button
              onClick={logout}
              className="icon-btn logout"
              aria-label="Sair"
              title="Sair"
            >
              <LogOut size={18} />
            </button>
          </div>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </div>
      </aside>
      {mobile && (
        <button
          className="mobile-scrim"
          aria-label="Fechar menu"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="main-shell">
        <header className="app-top">
          <button
            className="menu-toggle icon-btn"
            aria-label="Abrir menu"
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <span className="top-crumb">
            Painel <span>/</span>{" "}
            <strong>{nav.find((n) => n.key === active)?.label}</strong>
          </span>
          <div className="top-right">
            {onSearch && (
              <button
                className="icon-btn top-search"
                onClick={onSearch}
                aria-label="Busca global"
              >
                <Search size={19} />
                <span>Ctrl K</span>
              </button>
            )}
            <ThemeToggle />
            {demo ? (
              <span className="demo-pill">Dados fictícios</span>
            ) : (
              <span className="secure-label">
                <span /> Ambiente privado
              </span>
            )}
            <button
              className="icon-btn top-logout"
              onClick={logout}
              aria-label="Sair"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <main id="conteudo" className="app-content">
          {children}
        </main>
        {onQuick && (
          <nav className="bottom-nav" aria-label="Navegação mobile">
            <button
              aria-current={active === "overview" ? "page" : undefined}
              onClick={() => setActive("overview")}
            >
              <LayoutDashboard size={20} />
              <span>Início</span>
            </button>
            <button
              aria-current={active === "clients" ? "page" : undefined}
              onClick={() => setActive("clients")}
            >
              <Users size={20} />
              <span>Clientes</span>
            </button>
            <button className="quick-nav" onClick={onQuick}>
              <Plus size={24} />
              <span>Ação rápida</span>
            </button>
            <button
              aria-current={active === "deals" ? "page" : undefined}
              onClick={() => setActive("deals")}
            >
              <KanbanSquare size={20} />
              <span>Negócios</span>
            </button>
            <button onClick={() => setMobile(true)}>
              <Ellipsis size={22} />
              <span>Mais</span>
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
export function Header({
  kicker,
  title,
  description,
  actions,
}: {
  kicker?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        {kicker && <div className="page-kicker">{kicker}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
export function Add({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button className="btn btn-primary" onClick={onClick}>
      <Plus size={18} />
      {label}
    </button>
  );
}
export function Empty({
  text,
  action,
}: {
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-mark">—</div>
      <p>{text}</p>
      {action}
    </div>
  );
}
export function SearchField({
  value,
  onChange,
  placeholder = "Buscar…",
}: {
  value: string;
  onChange: (s: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="search-field">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
export function Table({
  headers,
  children,
}: {
  headers: string[];
  children: React.ReactNode;
}) {
  return (
    <div
      className="table-scroll"
      tabIndex={0}
      aria-label="Tabela, deslize para visualizar todas as colunas"
    >
      <table role="table">
        <thead role="rowgroup">
          <tr role="row">
            {headers.map((h, i) => (
              <th key={i} scope="col" role="columnheader">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {Children.map(children, (row) =>
            isValidElement<{ children?: React.ReactNode; role?: string }>(
              row,
            ) && row.type === "tr"
              ? cloneElement(row, {
                  role: "row",
                  children: Children.map(row.props.children, (cell, i) =>
                    isValidElement<{ role?: string; "data-label"?: string }>(
                      cell,
                    ) && cell.type === "td"
                      ? cloneElement(cell, {
                          role: "cell",
                          "data-label": headers[i] || "Ações",
                        })
                      : cell,
                  ),
                })
              : row,
          )}
        </tbody>
      </table>
    </div>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => {
      d?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal native-modal"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const rect = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom
          )
            close();
        }
      }}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button className="icon-btn" onClick={close} aria-label="Fechar">
          <X size={20} />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
export type Field = {
  name: string;
  label: string;
  type?: string;
  value?: string | number | boolean;
  required?: boolean;
  options?: { value: string; label: string }[];
  placeholder?: string;
  hint?: string;
  min?: string;
  max?: string;
};
export function DataForm({
  fields,
  onSubmit,
  submit = "Salvar",
  close,
}: {
  fields: Field[];
  onSubmit: (d: Record<string, unknown>) => Promise<void>;
  submit?: string;
  close?: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      className="form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const data = new FormData(e.currentTarget);
        const out: Record<string, unknown> = {};
        for (const f of fields) {
          const v = String(data.get(f.name) ?? "");
          out[f.name] =
            f.type === "checkbox"
              ? data.has(f.name)
              : f.type === "money"
                ? !f.required && v === ""
                  ? ""
                  : Math.round(Number(v) * 100)
                : f.type === "number"
                  ? Number(v)
                  : v;
        }
        try {
          await onSubmit(out);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {fields.map((f) => (
        <label
          key={f.name}
          className={f.type === "checkbox" ? "check-line" : ""}
        >
          {f.type === "checkbox" ? (
            <>
              <input name={f.name} type="checkbox" defaultChecked={!!f.value} />
              {f.label}
            </>
          ) : (
            <>
              {f.label}
              {f.options ? (
                <select
                  name={f.name}
                  required={f.required}
                  defaultValue={String(f.value ?? "")}
                >
                  {!f.value && <option value="">Selecione…</option>}
                  {f.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea
                  name={f.name}
                  required={f.required}
                  defaultValue={String(f.value ?? "")}
                  rows={4}
                  placeholder={f.placeholder}
                  maxLength={3000}
                />
              ) : (
                <input
                  name={f.name}
                  type={f.type === "money" ? "number" : (f.type ?? "text")}
                  defaultValue={String(f.value ?? "")}
                  required={f.required}
                  min={f.min ?? (f.type === "money" ? "0" : undefined)}
                  max={f.max}
                  step={f.type === "money" ? "0.01" : undefined}
                  placeholder={f.placeholder}
                  minLength={
                    f.type === "password" && f.name !== "current"
                      ? 12
                      : undefined
                  }
                  maxLength={f.type === "password" ? 128 : 254}
                />
              )}
            </>
          )}
          {f.hint && <small className="muted">{f.hint}</small>}
        </label>
      ))}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="form-actions">
        {close && (
          <button type="button" className="btn btn-outline" onClick={close}>
            Cancelar
          </button>
        )}
        <button disabled={busy} className="btn btn-primary">
          {busy ? "Salvando…" : submit}
        </button>
      </div>
    </form>
  );
}
export function RowActions({
  edit,
  remove,
  extra,
}: {
  edit?: () => void;
  remove?: () => void;
  extra?: React.ReactNode;
}) {
  return (
    <div className="row-actions">
      {extra}
      {edit && (
        <button className="btn btn-small btn-outline" onClick={edit}>
          Editar
        </button>
      )}
      {remove && (
        <button className="btn btn-small btn-danger-quiet" onClick={remove}>
          Excluir
        </button>
      )}
    </div>
  );
}
