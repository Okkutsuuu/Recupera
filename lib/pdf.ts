import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/** WinAnsi covers Latin-1 plus these; anything else would make pdf-lib throw. */
const EXTRA_WINANSI = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");

export function aWinAnsi(texto: string): string {
  return texto
    .normalize("NFC")
    .replace(/[‐-‒]/g, "-")
    .replace(/ | /g, " ")
    .replace(/\t/g, "    ")
    .split("")
    .map((c) => {
      const code = c.charCodeAt(0);
      if (c === "\n" || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || EXTRA_WINANSI.has(c)) {
        return c;
      }
      return "";
    })
    .join("");
}

/**
 * Builds the complaint as a one- or multi-page Letter-size PDF in the browser.
 * Letter (carta) is the usual paper size in Mexico.
 */
export async function cartaPdf(asunto: string, cuerpo: string): Promise<Blob> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(aWinAnsi(asunto));
  pdf.setCreator("Recupera");
  const fuente = await pdf.embedFont(StandardFonts.TimesRoman);
  const negrita = await pdf.embedFont(StandardFonts.TimesRomanBold);

  const [ancho, alto] = [612, 792];
  const margen = 72;
  const tam = 11.5;
  const interlinea = tam * 1.45;
  const maxAncho = ancho - margen * 2;
  const tinta = rgb(0.1, 0.12, 0.2);

  let pagina = pdf.addPage([ancho, alto]);
  let y = alto - margen;
  const nuevaLineaSiHaceFalta = () => {
    if (y < margen) {
      pagina = pdf.addPage([ancho, alto]);
      y = alto - margen;
    }
  };

  // Subject line
  for (const linea of partir(`Asunto: ${aWinAnsi(asunto)}`, negrita, tam, maxAncho)) {
    pagina.drawText(linea, { x: margen, y, size: tam, font: negrita, color: tinta });
    y -= interlinea;
  }
  y -= interlinea * 0.6;

  for (const parrafo of aWinAnsi(cuerpo).split("\n")) {
    if (parrafo.trim() === "") {
      y -= interlinea * 0.6;
      continue;
    }
    for (const linea of partir(parrafo, fuente, tam, maxAncho)) {
      nuevaLineaSiHaceFalta();
      pagina.drawText(linea, { x: margen, y, size: tam, font: fuente, color: tinta });
      y -= interlinea;
    }
  }

  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

type Medible = { widthOfTextAtSize(t: string, s: number): number };

function partir(texto: string, fuente: Medible, tam: number, maxAncho: number): string[] {
  const palabras = texto.split(/ +/);
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of palabras) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (fuente.widthOfTextAtSize(prueba, tam) <= maxAncho) {
      actual = prueba;
      continue;
    }
    if (actual) lineas.push(actual);
    // A single word wider than the line (a long URL): cut it by characters.
    let resto = palabra;
    while (fuente.widthOfTextAtSize(resto, tam) > maxAncho) {
      let corte = resto.length - 1;
      while (corte > 1 && fuente.widthOfTextAtSize(resto.slice(0, corte), tam) > maxAncho) corte--;
      lineas.push(resto.slice(0, corte));
      resto = resto.slice(corte);
    }
    actual = resto;
  }
  if (actual) lineas.push(actual);
  return lineas;
}
