import Anthropic from "@anthropic-ai/sdk";

export const MODEL = "claude-opus-5-5";

/**
 * Every Claude call goes through the beta endpoint so it can use the
 * server-side refusal fallback: if Opus 5.5 declines a request, the API reruns
 * it on the server-defined fallback model inside the same call.
 */
export function fallback(): { betas: Anthropic.AnthropicBeta[]; fallbacks: "default" } {
  return { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" };
}

let cached: Anthropic | null = null;

/** Reads ANTHROPIC_API_KEY from the environment. Never import this from client code. */
export function claude(): Anthropic {
  if (!cached) {
    cached = new Anthropic({ maxRetries: 1, timeout: 90_000 });
  }
  return cached;
}

export class AgentError extends Error {
  constructor(
    message: string,
    /** Short Spanish line safe to show the person. */
    public readonly mensaje: string,
  ) {
    super(message);
    this.name = "AgentError";
  }
}

/** Throws a friendly AgentError if the whole fallback chain declined. */
export function assertNotRefused(msg: { stop_reason: string | null }) {
  if (msg.stop_reason === "refusal") {
    throw new AgentError(
      "Claude declined the request (refusal)",
      "No pudimos procesar esta solicitud. Intenta con otra foto o describe el problema de otra forma.",
    );
  }
}

/** Turns SDK errors into a Spanish line for the person, most specific first. */
export function friendlyApiError(err: unknown): AgentError {
  if (err instanceof AgentError) return err;
  if (err instanceof Anthropic.AuthenticationError) {
    return new AgentError(err.message, "El servidor no tiene una clave de API válida.");
  }
  if (err instanceof Anthropic.RateLimitError) {
    return new AgentError(err.message, "Hay mucha demanda en este momento. Intenta de nuevo en un minuto.");
  }
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return new AgentError(err.message, "El servicio tardó demasiado en responder. Intenta de nuevo.");
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new AgentError(err.message, "No pudimos conectar con el servicio. Revisa tu conexión e intenta de nuevo.");
  }
  if (err instanceof Anthropic.APIError) {
    return new AgentError(`API error ${err.status}: ${err.message}`, "Algo falló del lado del servicio. Intenta de nuevo.");
  }
  const message = err instanceof Error ? err.message : String(err);
  return new AgentError(message, "Algo salió mal. Intenta de nuevo.");
}
