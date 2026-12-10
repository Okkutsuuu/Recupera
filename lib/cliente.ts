import type { EventoAgente } from "./tipos";

/**
 * POSTs the case to /api/recuperar and calls onEvento for every Server-Sent
 * Event. (EventSource only does GET, so the stream is read by hand.)
 */
export async function recuperarEnVivo(
  datos: FormData,
  onEvento: (e: EventoAgente) => void,
  signal?: AbortSignal,
  url = "/api/recuperar",
): Promise<void> {
  const res = await fetch(url, { method: "POST", body: datos, signal });
  if (!res.ok || !res.body) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.error ?? "No pudimos iniciar tu reclamo. Intenta de nuevo.");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let corte: number;
    while ((corte = buffer.indexOf("\n\n")) !== -1) {
      const bloque = buffer.slice(0, corte);
      buffer = buffer.slice(corte + 2);
      const data = bloque
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (data) onEvento(JSON.parse(data) as EventoAgente);
    }
  }
}
