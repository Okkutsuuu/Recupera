/**
 * Runs the Lector on a sample image.
 *   npm run test:lector                          (samples/duplicado.jpg)
 *   npm run test:lector -- samples/vuelo.jpg "Cancelaron mi vuelo"
 * Needs ANTHROPIC_API_KEY in .env.local.
 */
import { readFileSync } from "node:fs";
import { leerTicket } from "../lib/agents/lector";

const [file = "samples/duplicado.jpg", problema = "Me cobraron doble"] = process.argv.slice(2);
const mediaType = file.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
const started = Date.now();
const out = await leerTicket({
  imageBase64: readFileSync(file).toString("base64"),
  mediaType,
  problema,
});
console.log(JSON.stringify(out, null, 2));
console.log(`\n${((Date.now() - started) / 1000).toFixed(1)} s`);
