import Anthropic from "@anthropic-ai/sdk";
import { assertNotRefused, claude, fallback, MODEL } from "../claude";
import { reglasPara, REGLA_IDS, type Regla } from "../rules";
import { InvestigadorSchema, type Investigador, type Lector } from "../schemas";

type BetaMessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type BetaToolUnion = Anthropic.Beta.Messages.BetaToolUnion;

const LIMITE_MS = 45_000;
const MAX_REANUDACIONES = 3;
const HERRAMIENTA = "entregar_resultado";

/**
 * Claude researches with the server-side web tools, then reports through this
 * strict client tool. Strict mode guarantees the arguments match the schema;
 * zod checks them again before anything downstream reads them.
 */
const entregarResultado: BetaToolUnion = {
  name: HERRAMIENTA,
  description:
    "Entrega el resultado final de la investigación. Llámala una sola vez, al terminar de buscar. Cada dato de la empresa debe llevar la URL exacta de donde salió; si no encontraste un dato, usa null.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["autoridad", "reglas", "politicaEmpresa", "contacto", "notas"],
    properties: {
      autoridad: { type: "string", enum: ["PROFECO", "CONDUSEF"] },
      reglas: {
        type: "array",
        description: "Ids de las reglas que aplican, solo de la lista dada.",
        items: { type: "string", enum: REGLA_IDS },
      },
      politicaEmpresa: {
        anyOf: [
          {
            type: "object",
            additionalProperties: false,
            required: ["resumen", "url"],
            properties: {
              resumen: { type: "string", description: "Qué dice su política, en 1 a 3 frases en español." },
              url: { type: "string", description: "URL exacta de la página de la política." },
            },
          },
          { type: "null" },
        ],
      },
      contacto: {
        anyOf: [
          {
            type: "object",
            additionalProperties: false,
            required: ["tipo", "valor", "url"],
            properties: {
              tipo: { type: "string", enum: ["email", "formulario", "telefono", "otro"] },
              valor: { type: "string", description: "El correo, la URL del formulario o el teléfono." },
              url: { type: "string", description: "URL de la página donde aparece este contacto." },
            },
          },
          { type: "null" },
        ],
      },
      notas: { type: "string", description: "Una o dos frases para la persona sobre lo que encontraste o no." },
    },
  },
};

const HERRAMIENTAS: BetaToolUnion[] = [
  {
    type: "web_search_20260318",
    name: "web_search",
    max_uses: 4,
    user_location: { type: "approximate", country: "MX", timezone: "America/Mexico_City" },
  },
  { type: "web_fetch_20260318", name: "web_fetch", max_uses: 3, max_content_tokens: 8000 },
  entregarResultado,
];

const SYSTEM = `Eres el Investigador de Recupera, una app que ayuda a consumidores en México a reclamar a una empresa.
Recibes lo que se leyó del ticket y el problema de la persona.

Tu trabajo:
1. Busca en la web, para esa empresa en México, su política de devoluciones, reembolsos, cancelaciones o compensaciones según el caso.
2. Busca su mejor contacto de atención a clientes: un correo de atención o quejas es lo mejor; si no hay, la URL de su formulario de contacto; si no, un teléfono.
3. Decide la autoridad: "CONDUSEF" solo si el reclamo es contra un banco o emisor de tarjeta por un cargo que el banco no quiere corregir; en todo lo demás, "PROFECO".
4. Elige de la lista de reglas las que aplican al caso, por id. No escribas ni cites leyes por tu cuenta: solo ids de la lista.
5. Llama a ${HERRAMIENTA} una sola vez con el resultado.

Reglas firmes:
- Cada dato de la empresa lleva la URL exacta de la página donde lo viste. Si no lo viste en una página, usa null.
- No inventes correos: solo uno que aparezca escrito en una página que consultaste.
- Sé breve: pocas búsquedas, bien dirigidas. Si el nombre del comercio es ambiguo, usa el RFC o la ciudad para ubicarlo.`;

function mensajeInicial(lectura: Lector, reglas: Regla[]): string {
  const reglasTxt = reglas.map((r) => `- ${r.id}: ${r.articulo}. ${r.resumen}`).join("\n");
  return `Datos del ticket:
${JSON.stringify(
  {
    comercio: lectura.comercio,
    rfc: lectura.rfc,
    fecha: lectura.fecha,
    total: lectura.total,
    moneda: lectura.moneda,
    metodoPago: lectura.metodoPago,
    folio: lectura.folio,
    conceptos: lectura.conceptos,
  },
  null,
  2,
)}

Problema de la persona: ${lectura.problema}
Tipo de caso: ${lectura.tipoCaso}

Reglas disponibles (cita solo estos ids):
${reglasTxt}`;
}

/** What goes out when the research could not finish: the law, no company facts. */
export function resultadoSinBusqueda(lectura: Lector, motivo: string): Investigador {
  const reglas = reglasPara(lectura.tipoCaso).map((r) => r.id);
  return { autoridad: "PROFECO", reglas, politicaEmpresa: null, contacto: null, notas: motivo };
}

/** Keeps only rule ids that exist and fit the case, and company facts that carry a URL. */
export function depurar(lectura: Lector, crudo: Investigador): Investigador {
  const permitidas = new Set(reglasPara(lectura.tipoCaso, crudo.autoridad).map((r) => r.id));
  let reglas = [...new Set(crudo.reglas)].filter((id) => permitidas.has(id));
  if (crudo.autoridad === "CONDUSEF" && !reglas.includes("condusef")) reglas.push("condusef");
  if (reglas.length === 0) reglas = [...permitidas];
  const esUrl = (u: string) => /^https?:\/\/\S+$/i.test(u.trim());
  const politicaEmpresa =
    crudo.politicaEmpresa && esUrl(crudo.politicaEmpresa.url) && crudo.politicaEmpresa.resumen.trim()
      ? { resumen: crudo.politicaEmpresa.resumen.trim(), url: crudo.politicaEmpresa.url.trim() }
      : null;
  let contacto = crudo.contacto && esUrl(crudo.contacto.url) && crudo.contacto.valor.trim() ? crudo.contacto : null;
  if (contacto?.tipo === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contacto.valor.trim())) contacto = null;
  if (contacto) contacto = { ...contacto, valor: contacto.valor.trim(), url: contacto.url.trim() };
  return { autoridad: crudo.autoridad, reglas, politicaEmpresa, contacto, notas: crudo.notas.trim() };
}

export async function investigar(lectura: Lector): Promise<Investigador> {
  if (!lectura.comercio) {
    return resultadoSinBusqueda(lectura, "No se leyó el nombre del comercio, así que no busqué su política ni su contacto.");
  }

  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), LIMITE_MS);
  const messages: BetaMessageParam[] = [
    { role: "user", content: mensajeInicial(lectura, reglasPara(lectura.tipoCaso, "CONDUSEF")) },
  ];
  let container: string | undefined;

  try {
    for (let vuelta = 0; vuelta <= MAX_REANUDACIONES; vuelta++) {
      const msg = await claude().beta.messages.create(
        {
          model: MODEL,
          max_tokens: 16000,
          ...fallback(),
          output_config: { effort: "medium" },
          system: SYSTEM,
          tools: HERRAMIENTAS,
          messages,
          ...(container ? { container } : {}),
        },
        { signal: control.signal },
      );
      assertNotRefused(msg);
      if (msg.container?.id) container = msg.container.id;

      const entrega = msg.content.find(
        (b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use" && b.name === HERRAMIENTA,
      );
      if (entrega) {
        const parsed = InvestigadorSchema.safeParse(entrega.input);
        if (!parsed.success) throw new Error(`Investigador returned invalid input: ${parsed.error.message}`);
        return depurar(lectura, parsed.data);
      }

      if (msg.stop_reason === "pause_turn") {
        // The server-side tool loop hit its limit; send the turn back unchanged to resume.
        messages.push({ role: "assistant", content: msg.content });
        continue;
      }

      // Ended without reporting: ask once, then give up gracefully.
      messages.push({ role: "assistant", content: msg.content });
      messages.push({ role: "user", content: `Llama ahora a ${HERRAMIENTA} con lo que encontraste.` });
    }
    return resultadoSinBusqueda(lectura, "No terminé de investigar a la empresa; el reclamo se basa en la ley.");
  } catch (err) {
    if (control.signal.aborted) {
      return resultadoSinBusqueda(
        lectura,
        "La búsqueda de la política y el contacto de la empresa tardó demasiado; el reclamo se basa en la ley.",
      );
    }
    throw err;
  } finally {
    clearTimeout(reloj);
  }
}
