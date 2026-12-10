/**
 * Scores the Lector against receipts whose correct reading is known.
 *   npm run eval:lector -- casos.json
 * casos.json: [{ "archivo": "ruta.jpg", "problema": "...", "esperado": { campo: valor } }]
 * Paths are relative to the JSON file. An expected null means the field is not
 * on the photo: any value Claude returns for it counts as invented.
 * Needs ANTHROPIC_API_KEY in .env.local. Each case is one paid Claude call.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { leerTicket, type ImageMediaType } from "../lib/agents/lector";
import type { Lector } from "../lib/schemas";

type Caso = { archivo: string; problema: string; esperado: Partial<Lector> };

const archivoCasos = process.argv[2];
if (!archivoCasos) throw new Error("Usage: npm run eval:lector -- casos.json");
const casos: Caso[] = JSON.parse(readFileSync(archivoCasos, "utf8"));
const base = dirname(resolve(archivoCasos));

const normal = (s: unknown) =>
  String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");

function compara(campo: string, esperado: unknown, obtenido: unknown): boolean {
  if (esperado === null) return obtenido === null || obtenido === undefined;
  if (obtenido === null || obtenido === undefined) return false;
  if (typeof esperado === "number") return Math.abs(Number(obtenido) - esperado) < 0.011;
  if (campo === "comercio") return normal(obtenido).includes(normal(esperado)) || normal(esperado).includes(normal(obtenido));
  return normal(obtenido) === normal(esperado);
}

function tipoDe(archivo: string): ImageMediaType {
  const ext = archivo.toLowerCase().split(".").pop();
  return ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
}

let bien = 0;
let total = 0;
for (const caso of casos) {
  const ruta = resolve(base, caso.archivo);
  const inicio = Date.now();
  try {
    const out = await leerTicket({
      imageBase64: readFileSync(ruta).toString("base64"),
      mediaType: tipoDe(ruta),
      problema: caso.problema,
    });
    const segundos = ((Date.now() - inicio) / 1000).toFixed(1);
    console.log(`\n${caso.archivo}  (${segundos} s, confianza ${out.confianza})`);
    for (const [campo, esperado] of Object.entries(caso.esperado)) {
      const obtenido = out[campo as keyof Lector];
      const ok = compara(campo, esperado, obtenido);
      total++;
      if (ok) bien++;
      console.log(`  ${ok ? "ok " : "MAL"} ${campo}: esperado ${JSON.stringify(esperado)}, obtuvo ${JSON.stringify(obtenido)}`);
    }
    console.log(`  ilegibles: ${JSON.stringify(out.camposIlegibles)}`);
  } catch (e) {
    total += Object.keys(caso.esperado).length;
    console.log(`\n${caso.archivo}  ERROR ${(e as Error).message}`);
  }
}
console.log(`\n${bien}/${total} campos correctos (${((100 * bien) / Math.max(1, total)).toFixed(1)}%)`);
