import type { Calculo } from "./agents/calculador";
import type { Investigador, Lector, Redactor } from "./schemas";

export type AgenteId = "lector" | "investigador" | "calculador" | "redactor";

/** Everything the four agents produced for one case. */
export type ResultadoFinal = {
  lectura: Lector;
  investigacion: Investigador;
  calculo: Calculo;
  carta: Redactor;
  /** Cited rules, resolved so the client does not need lib/rules.ts at runtime. */
  fuentes: { titulo: string; url: string }[];
};

/** One Server-Sent Event from /api/recuperar. */
export type EventoAgente =
  | { tipo: "agente"; agente: AgenteId; estado: "trabajando" | "listo" | "error"; mensaje: string }
  | { tipo: "final"; resultado: ResultadoFinal }
  | { tipo: "error"; mensaje: string };
