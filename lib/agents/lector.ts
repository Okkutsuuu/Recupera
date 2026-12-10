import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AgentError, assertNotRefused, claude, fallback, MODEL } from "../claude";
import { LectorSchema, type Lector } from "../schemas";

export type ImageMediaType = "image/jpeg" | "image/png" | "image/webp" | "image/gif";

const SYSTEM = `Eres el Lector de Recupera, una app que ayuda a consumidores en México a reclamar cobros indebidos.
Recibes la foto de un ticket, factura, estado de cuenta, confirmación de compra o pase de abordar, y una línea de la persona sobre qué pasó.

Extrae los datos exactamente como aparecen. Nunca inventes ni adivines un valor: si un campo no se ve o no se puede leer, usa null y agrega su nombre a camposIlegibles.
- fecha: formato AAAA-MM-DD. Los tickets mexicanos suelen usar día/mes/año. Si falta el año, el mes o el día, usa null y agrega "fecha" a camposIlegibles: no completes la fecha con el año actual ni con otro.
- total: lo que se pagó al final (TOTAL, TOTAL A PAGAR, IMPORTE TOTAL), con impuestos incluidos; no el subtotal, el cambio ni lo recibido en efectivo.
- total y los importes: números con punto decimal, sin símbolo ni separador de miles (1240.5, no "$1,240.50"). Lee el separador por contexto: en "12,50 €" la coma es decimal.
- moneda: código ISO de la moneda que se ve en el documento ("MXN" para pesos mexicanos, "USD", "EUR", "PLN"...). Si no hay ninguna señal, usa null.
- problema: la línea de la persona, corregida y clara, en primera persona, sin agregar hechos.
- tipoCaso:
  - "cobro_duplicado": cobro doble, cargo no reconocido o cobro mayor al precio mostrado.
  - "producto_defectuoso": llegó roto, no funciona, o es distinto a lo anunciado.
  - "vuelo": vuelo cancelado o retrasado.
  - "suscripcion": cargo recurrente o renovación que no autorizó.
  - "otro": cualquier otra cosa.
- confianza: de 0 a 1, qué tan seguro estás de la lectura en conjunto.`;

export async function leerTicket(input: {
  imageBase64: string;
  mediaType?: ImageMediaType;
  problema: string;
}): Promise<Lector> {
  const problema = input.problema.trim().slice(0, 600);
  const msg = await claude().beta.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    ...fallback(),
    output_config: { effort: "low", format: betaZodOutputFormat(LectorSchema) },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: input.mediaType ?? "image/jpeg",
              data: input.imageBase64,
            },
          },
          { type: "text", text: `Lo que pasó, en palabras de la persona: "${problema || "(no lo escribió)"}"` },
        ],
      },
    ],
  }, { timeout: 40_000 });
  assertNotRefused(msg);
  if (msg.stop_reason === "max_tokens" || !msg.parsed_output) {
    throw new AgentError("Lector returned no parsed output", "No pude leer bien el documento. Intenta con una foto más clara.");
  }
  return normalizarLectura(msg.parsed_output);
}

/** Checks Claude cannot be trusted to do: a real calendar date, a positive total. */
export function normalizarLectura(out: Lector): Lector {
  const ilegibles = new Set(out.camposIlegibles);
  let fecha = out.fecha?.trim() ?? null;
  if (fecha && !fechaValida(fecha)) {
    fecha = null;
    ilegibles.add("fecha");
  }
  let total = out.total;
  if (total != null && !(Number.isFinite(total) && total > 0)) {
    total = null;
    ilegibles.add("total");
  }
  const moneda = out.moneda?.trim().toUpperCase() || null;
  return {
    ...out,
    fecha,
    total,
    moneda,
    camposIlegibles: [...ilegibles],
    confianza: Math.min(1, Math.max(0, out.confianza)),
  };
}

function fechaValida(f: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f);
  if (!m) return false;
  const [a, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(a, mes - 1, dia));
  return a >= 1990 && a <= 2100 && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}
