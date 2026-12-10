import { writeFile } from "node:fs/promises";
import path from "node:path";
import { esDemoId } from "@/lib/demos";

/**
 * Development only: saves the last good live result of a demo case to
 * public/demo/<id>.json, so it can be shown as "Ejemplo guardado" when a live
 * run fails. In production this route does nothing.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return Response.json({ error: "Solo disponible en desarrollo." }, { status: 404 });
  }
  const body = await request.json().catch(() => null);
  const id = String(body?.id ?? "");
  if (!esDemoId(id) || !body?.resultado?.carta?.cuerpo) {
    return Response.json({ error: "Datos inválidos." }, { status: 400 });
  }
  const archivo = path.join(process.cwd(), "public", "demo", `${id}.json`);
  const guardado = { guardadoEn: new Date().toISOString(), resultado: body.resultado };
  await writeFile(archivo, JSON.stringify(guardado, null, 2) + "\n", "utf8");
  return Response.json({ ok: true, archivo: `public/demo/${id}.json` });
}
