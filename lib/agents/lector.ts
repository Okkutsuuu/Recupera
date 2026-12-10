import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AgentError, assertNotRefused, claude, fallback, MODEL } from "../claude";
import { LectorSchema, type Lector } from "../schemas";

export type ImageMediaType = "image/jpeg" | "image/png" | "image/webp" | "image/gif";

const SYSTEM = `Eres el Lector de Recupera, una app que ayuda a consumidores en México a reclamar cobros indebidos.
Recibes la foto de un ticket, factura, estado de cuenta, confirmación de compra o pase de abordar, y una línea de la persona sobre qué pasó.

Extrae los datos exactamente como aparecen. Nunca inventes ni adivines un valor: si un campo no se ve o no se puede leer, usa null y agrega su nombre a camposIlegibles.
- fecha: formato AAAA-MM-DD. Los tickets mexicanos suelen usar día/mes/año.
- total y los importes: números sin símbolo ni comas (1240.5, no "$1,240.50").
- moneda: "MXN" si el ticket está en pesos mexicanos.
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
  const out = msg.parsed_output;
  return { ...out, confianza: Math.min(1, Math.max(0, out.confianza)) };
}
