export async function api<T = unknown>(
  action: string,
  data?: unknown,
): Promise<T> {
  const response = await fetch("/api/commands", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, data }),
    cache: "no-store",
  });
  const result = await response
    .json()
    .catch(() => ({ error: "Resposta inválida do servidor." }));
  if (!response.ok || !result.ok)
    throw new Error(result.error ?? "Não foi possível concluir.");
  return result.data as T;
}
export function download(
  filename: string,
  body: string,
  type = "application/json",
) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Authentication boundaries deliberately discard the entire in-memory client cache.
export function freshNavigate(path: string) {
  window.location.assign(new URL(path, window.location.origin).href);
}
