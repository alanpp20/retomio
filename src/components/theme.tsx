"use client";
import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
export function Theme() {
  useEffect(() => {
    const value = localStorage.getItem("retomio-theme");
    document.documentElement.dataset.theme =
      value === "dark" ? "dark" : "light";
    if (
      "serviceWorker" in navigator &&
      (location.protocol === "https:" || location.hostname === "localhost")
    )
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* Installation is optional; the online app still works. */
      });
  }, []);
  return null;
}
function getTheme() {
  return localStorage.getItem("retomio-theme") === "dark";
}
function subscribe(notify: () => void) {
  window.addEventListener("retomio-theme", notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener("retomio-theme", notify);
    window.removeEventListener("storage", notify);
  };
}
export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, getTheme, () => false);
  return (
    <button
      className="icon-btn theme-toggle"
      title={dark ? "Tema claro" : "Tema escuro"}
      aria-label={dark ? "Ativar tema claro" : "Ativar tema escuro"}
      onClick={() => {
        const next = !dark;

        document.documentElement.dataset.theme = next ? "dark" : "light";
        localStorage.setItem("retomio-theme", next ? "dark" : "light");
        window.dispatchEvent(new Event("retomio-theme"));
      }}
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
