import Anthropic from "@anthropic-ai/sdk";
import { calcular, type ExtrasCalculo } from "./agents/calculador";
import { investigar, resultadoSinBusqueda } from "./agents/investigador";
import { leerTicket, type ImageMediaType } from "./agents/lector";
import { redactar, reglasCitadas, type Firmante } from "./agents/redactor";
import { friendlyApiError } from "./claude";
import { fmtFechaCorta, fmtMonto } from "./formato";
import { reglaPorId } from "./rules";
import { InvestigadorSchema, LectorSchema, RedactorSchema } from "./schemas";
import type { EventoAgente, ResultadoFinal } from "./tipos";

export type Entrada = {
  imageBase64: string;
  mediaType: ImageMediaType;
  problema: string;
  firmante: Firmante;
  extras: ExtrasCalculo;
};

type Emitir = (e: EventoAgente) => void;

/**
 * Runs fn; if its output was invalid (failed a schema or a check), runs it once
 * more. API errors are not retried here: the SDK already retried the transient ones.
 */
async function conReintento<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof Anthropic.APIError) throw err;
    console.warn("[recuperar] invalid output, retrying once:", err instanceof Error ? err.message : err);
    return await fn();
  }
}

export async function recuperar(entrada: Entrada, emitir: Emitir): Promise<ResultadoFinal> {
  // 1. Lector
  emitir({ tipo: "agente", agente: "lector", estado: "trabajando", mensaje: "Leyendo tu ticket…" });
  let lectura;
  try {
    lectura = await conReintento(async () =>
      LectorSchema.parse(
        await leerTicket({ imageBase64: entrada.imageBase64, mediaType: entrada.mediaType, problema: entrada.problema }),
      ),
    );
  } catch (err) {
    const e = friendlyApiError(err);
    emitir({ tipo: "agente", agente: "lector", estado: "error", mensaje: e.mensaje });
    throw e;
  }
  emitir({ tipo: "agente", agente: "lector", estado: "listo", mensaje: lineaLector(lectura) });

  // 2. Investigador: if it fails, the letter still goes out with the law.
  emitir({
    tipo: "agente",
    agente: "investigador",
    estado: "trabajando",
    mensaje: lectura.comercio ? `Buscando la política y el contacto de ${lectura.comercio}…` : "Revisando qué dice la ley…",
  });
  let investigacion;
  try {
    investigacion = await conReintento(async () => InvestigadorSchema.parse(await investigar(lectura)));
  } catch (err) {
    console.error("[recuperar] investigador failed:", err instanceof Error ? err.message : err);
    investigacion = resultadoSinBusqueda(lectura, "No pude consultar la página de la empresa; el reclamo se basa en la ley.");
  }
  emitir({ tipo: "agente", agente: "investigador", estado: "listo", mensaje: lineaInvestigador(investigacion) });

  // 3. Calculador (plain code)
  emitir({ tipo: "agente", agente: "calculador", estado: "trabajando", mensaje: "Calculando cuánto te deben…" });
  const calculo = calcular(lectura, investigacion, entrada.extras);
  emitir({
    tipo: "agente",
    agente: "calculador",
    estado: "listo",
    mensaje:
      calculo.montoReclamado != null
        ? `Te deben ${fmtMonto(calculo.montoReclamado)}`
        : "Este caso no tiene un monto fijo; pediremos que lo resuelvan",
  });

  // 4. Redactor
  emitir({ tipo: "agente", agente: "redactor", estado: "trabajando", mensaje: "Escribiendo tu reclamo…" });
  let carta;
  try {
    carta = await conReintento(async () =>
      RedactorSchema.parse(await redactar(lectura, investigacion, calculo, entrada.firmante)),
    );
  } catch (err) {
    const e = friendlyApiError(err);
    emitir({ tipo: "agente", agente: "redactor", estado: "error", mensaje: e.mensaje });
    throw e;
  }
  emitir({ tipo: "agente", agente: "redactor", estado: "listo", mensaje: "Tu reclamo está listo" });

  return { lectura, investigacion, calculo, carta, fuentes: fuentesDe(investigacion, calculo) };
}

function lineaLector(l: { comercio: string | null; total: number | null; fecha: string | null }) {
  const partes = [l.comercio, l.total != null ? fmtMonto(l.total) : null, fmtFechaCorta(l.fecha)].filter(Boolean);
  return partes.length ? `Leí tu ticket: ${partes.join(", ")}` : "Leí tu ticket, pero varios datos no se ven bien";
}

function lineaInvestigador(i: ResultadoFinal["investigacion"]) {
  if (i.politicaEmpresa && i.contacto) return "Encontré su política y su contacto de atención";
  if (i.politicaEmpresa) return "Encontré su política; no encontré un correo de atención";
  if (i.contacto) return "Encontré su contacto de atención y las reglas que aplican";
  return "No encontré su política en línea; el reclamo se basa en la ley";
}

function fuentesDe(investigacion: ResultadoFinal["investigacion"], calculo: ResultadoFinal["calculo"]) {
  const fuentes = reglasCitadas(investigacion, calculo).map((r) => ({ titulo: r.articulo, url: r.fuenteUrl }));
  if (investigacion.politicaEmpresa) {
    fuentes.push({ titulo: "Política de la empresa", url: investigacion.politicaEmpresa.url });
  }
  if (investigacion.contacto) {
    fuentes.push({ titulo: "Contacto de atención de la empresa", url: investigacion.contacto.url });
  }
  const concilianet = reglaPorId("concilianet");
  if (concilianet && investigacion.autoridad === "PROFECO") {
    fuentes.push({ titulo: "Concilianet (PROFECO)", url: concilianet.fuenteUrl });
  }
  return fuentes;
}

