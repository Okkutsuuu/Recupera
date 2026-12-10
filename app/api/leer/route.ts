import { leerTicket, type ImageMediaType } from "@/lib/agents/lector";
import { friendlyApiError } from "@/lib/claude";

export const maxDuration = 60;

const ALLOWED: ImageMediaType[] = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_BYTES = 5 * 1024 * 1024; // Claude's per-image limit

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Envía la foto como formulario (multipart/form-data)." }, { status: 400 });
  }
  const image = form.get("image");
  const problema = String(form.get("problema") ?? "");
  if (!(image instanceof Blob) || image.size === 0) {
    return Response.json({ error: "Falta la foto del ticket." }, { status: 400 });
  }
  const mediaType = (image.type || "image/jpeg") as ImageMediaType;
  if (!ALLOWED.includes(mediaType)) {
    return Response.json({ error: "Usa una foto JPG o PNG." }, { status: 415 });
  }
  if (image.size > MAX_BYTES) {
    return Response.json({ error: "La foto es muy grande. Intenta con una más ligera." }, { status: 413 });
  }
  try {
    const imageBase64 = Buffer.from(await image.arrayBuffer()).toString("base64");
    const lectura = await leerTicket({ imageBase64, mediaType, problema });
    return Response.json(lectura);
  } catch (err) {
    const e = friendlyApiError(err);
    console.error("[/api/leer]", e.message);
    return Response.json({ error: e.mensaje }, { status: 502 });
  }
}
