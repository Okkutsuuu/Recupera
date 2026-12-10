import type { ImageMediaType } from "@/lib/agents/lector";
import type { ExtrasCalculo } from "@/lib/agents/calculador";
import { friendlyApiError } from "@/lib/claude";
import { recuperar } from "@/lib/orquestador";
import type { EventoAgente } from "@/lib/tipos";

export const maxDuration = 300;

const ALLOWED: ImageMediaType[] = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_BYTES = 5 * 1024 * 1024;

function numero(v: FormDataEntryValue | null): number | undefined {
  if (typeof v !== "string" || v.trim() === "") return undefined;
  const n = Number(v.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function texto(v: FormDataEntryValue | null, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

/**
 * The Deska panel calls this route from a sandbox whose requests send
 * Origin: null, so the route answers any origin. It holds no cookies or
 * sessions, so a wildcard exposes nothing extra.
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

function errorJson(mensaje: string, status: number) {
  return Response.json({ error: mensaje }, { status, headers: CORS });
}

/**
 * POST multipart/form-data: image, problema, nombre, correo, and for flights
 * vueloSituacion ("cancelado" | "retrasado"), vueloHoras, precioBoleto.
 * Answers with Server-Sent Events: one per agent step, then the final result.
 */
export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorJson("Envía la foto como formulario (multipart/form-data).", 400);
  }
  const image = form.get("image");
  if (!(image instanceof Blob) || image.size === 0) return errorJson("Falta la foto del ticket.", 400);
  const mediaType = (image.type || "image/jpeg") as ImageMediaType;
  if (!ALLOWED.includes(mediaType)) return errorJson("Usa una foto JPG o PNG.", 415);
  if (image.size > MAX_BYTES) return errorJson("La foto es muy grande. Intenta con una más ligera.", 413);

  const situacion = texto(form.get("vueloSituacion"), 20);
  const extras: ExtrasCalculo = {
    vuelo: {
      situacion: situacion === "cancelado" || situacion === "retrasado" ? situacion : undefined,
      horasRetraso: numero(form.get("vueloHoras")),
      precioBoleto: numero(form.get("precioBoleto")),
    },
  };
  const entrada = {
    imageBase64: Buffer.from(await image.arrayBuffer()).toString("base64"),
    mediaType,
    problema: texto(form.get("problema"), 600),
    firmante: { nombre: texto(form.get("nombre"), 120), correo: texto(form.get("correo"), 160) },
    extras,
  };

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let abierto = true;
      const enviar = (e: EventoAgente) => {
        if (abierto) controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
      };
      // Comment lines keep mobile networks and proxies from closing an idle stream.
      const latido = setInterval(() => abierto && controller.enqueue(encoder.encode(": latido\n\n")), 10_000);
      try {
        const resultado = await recuperar(entrada, enviar);
        enviar({ tipo: "final", resultado });
      } catch (err) {
        const e = friendlyApiError(err);
        console.error("[/api/recuperar]", e.message);
        enviar({ tipo: "error", mensaje: e.mensaje });
      } finally {
        clearInterval(latido);
        abierto = false;
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      ...CORS,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
