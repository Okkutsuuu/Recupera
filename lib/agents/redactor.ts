import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AgentError, assertNotRefused, claude, fallback, MODEL } from "../claude";
import { fmtFecha, fmtFechaLarga, fmtMXN, redondear } from "../formato";
import { reglaPorId, type Regla } from "../rules";
import { RedactorSchema, type Investigador, type Lector, type Redactor } from "../schemas";
import type { Calculo } from "./calculador";

export type Firmante = { nombre: string; correo: string };

const SYSTEM = `Eres el Redactor de Recupera. Escribes, en primera persona y en nombre del consumidor, un reclamo formal y cortés en español de México dirigido al área de atención a clientes de la empresa.

La carta contiene, en este orden:
1. La fecha que se te da.
2. A quién va dirigida (atención a clientes de la empresa).
3. Quién escribe (nombre del consumidor) y qué compró: comercio, fecha, folio y total, tal como se te dan.
4. Qué pasó, en dos o tres frases.
5. Lo que pide: el monto exacto con el desglose del cálculo, tal cual. Si no hay monto, pide que la empresa lo resuelva y di cómo (reposición, devolución o aclaración, según el caso).
6. Las reglas que lo respaldan, citando el artículo tal como se te da y explicándolo en una frase.
7. La petición de una respuesta por escrito en un plazo de 5 días hábiles, como petición del consumidor (no como plazo legal).
8. El cierre: si no hay solución, presentará una queja ante la autoridad que se te indica.
9. Despedida y firma con nombre y correo.

Reglas firmes:
- No agregues ninguna ley, artículo, monto, fecha ni hecho que no esté en los datos. Escribe los montos exactamente como se te dan (formato $1,234.56 MXN).
- Si falta un dato (folio, fecha, nombre), omítelo con naturalidad; no escribas "[folio]" ni marcadores.
- Tono firme y respetuoso, sin amenazas ni adjetivos de más. Sin markdown: texto plano con saltos de línea.
- El asunto es corto: tipo de reclamo, comercio y folio o fecha.`;

function hoyEnMexico(): Date {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date());
  const n = (t: string) => Number(p.find((x) => x.type === t)?.value);
  return new Date(n("year"), n("month") - 1, n("day"));
}

export function reglasCitadas(investigacion: Investigador, calculo: Calculo): Regla[] {
  const ids = [...new Set([...calculo.reglaIds, ...investigacion.reglas])].filter(
    (id) => id !== "concilianet", // routing info for the "si no responden" card, not a basis for the claim
  );
  return ids.map(reglaPorId).filter((r): r is Regla => Boolean(r));
}

function datosParaCarta(
  lectura: Lector,
  investigacion: Investigador,
  calculo: Calculo,
  firmante: Firmante,
  fecha: Date,
) {
  return {
    fechaDeHoy: fmtFechaLarga(fecha),
    consumidor: { nombre: firmante.nombre.trim() || null, correo: firmante.correo.trim() || null },
    compra: {
      comercio: lectura.comercio,
      fecha: fmtFecha(lectura.fecha),
      folio: lectura.folio,
      total: lectura.total != null ? fmtMXN(lectura.total) : null,
      metodoPago: lectura.metodoPago,
      conceptos: lectura.conceptos.map((c) => ({
        descripcion: c.descripcion,
        cantidad: c.cantidad,
        importe: c.importe != null ? fmtMXN(c.importe) : null,
      })),
    },
    quepaso: lectura.problema,
    tipoCaso: lectura.tipoCaso,
    montoReclamado: calculo.montoReclamado != null ? fmtMXN(calculo.montoReclamado) : null,
    desglose: calculo.desglose.map((d) => ({ concepto: d.concepto, monto: fmtMXN(d.monto) })),
    formula: calculo.formula,
    reglas: reglasCitadas(investigacion, calculo).map((r) => ({ articulo: r.articulo, dice: r.resumen })),
    politicaDeLaEmpresa: investigacion.politicaEmpresa?.resumen ?? null,
    autoridad: investigacion.autoridad,
  };
}

/** Every peso amount the letter may mention. */
export function montosPermitidos(lectura: Lector, calculo: Calculo): Set<number> {
  const s = new Set<number>();
  const add = (n: number | null | undefined) => {
    if (typeof n === "number" && Number.isFinite(n)) s.add(redondear(n));
  };
  add(lectura.total);
  add(calculo.montoReclamado);
  calculo.desglose.forEach((d) => add(d.monto));
  lectura.conceptos.forEach((c) => add(c.importe));
  return s;
}

/**
 * Checks the letter against its inputs. Returns the problems found; empty
 * means the letter only uses amounts and articles it was given.
 */
export function revisarCarta(carta: Redactor, lectura: Lector, calculo: Calculo, reglas: Regla[]): string[] {
  const problemas: string[] = [];
  const montos = montosPermitidos(lectura, calculo);
  for (const m of carta.cuerpo.matchAll(/\$\s?([\d,]+(?:\.\d{1,2})?)/g)) {
    const n = redondear(Number(m[1].replace(/,/g, "")));
    if (!montos.has(n)) problemas.push(`monto no permitido: ${m[0]}`);
  }
  const articulos = new Set(
    reglas.flatMap((r) => [...r.articulo.matchAll(/art[íi]culo\s+(\d+\s*(?:bis|ter)?)/gi)].map((m) => norm(m[1]))),
  );
  for (const m of carta.cuerpo.matchAll(/art[íi]culos?\s+(\d+\s*(?:bis|ter)?)/gi)) {
    if (!articulos.has(norm(m[1]))) problemas.push(`artículo no permitido: ${m[0]}`);
  }
  if (/\[[^\]]+\]/.test(carta.cuerpo)) problemas.push("la carta tiene marcadores sin llenar");
  if (carta.cuerpo.trim().length < 200) problemas.push("la carta es demasiado corta");
  return problemas;
}

function norm(s: string) {
  return s.toLowerCase().replace(/\s+/g, "");
}

export async function redactar(
  lectura: Lector,
  investigacion: Investigador,
  calculo: Calculo,
  firmante: Firmante,
): Promise<Redactor> {
  const datos = datosParaCarta(lectura, investigacion, calculo, firmante, hoyEnMexico());
  const msg = await claude().beta.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    ...fallback(),
    output_config: { effort: "low", format: betaZodOutputFormat(RedactorSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: `Datos para la carta:\n${JSON.stringify(datos, null, 2)}` }],
  }, { timeout: 60_000 });
  assertNotRefused(msg);
  if (!msg.parsed_output) {
    throw new AgentError("Redactor returned no parsed output", "No pude terminar de escribir el reclamo.");
  }
  const carta = {
    asunto: msg.parsed_output.asunto.trim(),
    cuerpo: msg.parsed_output.cuerpo.replace(/\r\n/g, "\n").trim(),
  };
  const problemas = revisarCarta(carta, lectura, calculo, reglasCitadas(investigacion, calculo));
  if (problemas.length) {
    throw new AgentError(`Redactor letter failed checks: ${problemas.join("; ")}`, "El reclamo no pasó la revisión.");
  }
  return carta;
}
