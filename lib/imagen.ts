/**
 * Shrinks a photo in the browser before upload: at most 1600 px on the long
 * side, JPEG quality 0.8. iPhone photos (often HEIC, 4000+ px) come out at a
 * few hundred KB. Safari decodes HEIC in <img> and applies EXIF rotation when
 * drawing, so the JPEG comes out upright.
 */
export async function prepararFoto(file: Blob, maxLado = 1600, calidad = 0.8): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      throw new Error("No pudimos abrir esa imagen. Usa una foto JPG o PNG.");
    }
    const escala = Math.min(1, maxLado / Math.max(img.naturalWidth, img.naturalHeight));
    const ancho = Math.max(1, Math.round(img.naturalWidth * escala));
    const alto = Math.max(1, Math.round(img.naturalHeight * escala));
    const canvas = document.createElement("canvas");
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Tu navegador no pudo preparar la foto.");
    ctx.fillStyle = "#fff"; // transparent PNGs become white, not black
    ctx.fillRect(0, 0, ancho, alto);
    ctx.drawImage(img, 0, 0, ancho, alto);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", calidad));
    if (!blob) throw new Error("Tu navegador no pudo preparar la foto.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
