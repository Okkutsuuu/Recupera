const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGOS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** Rounds to centavos without float drift (1.005 -> 1.01). */
export function redondear(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** $1,234.56 (no currency code). */
export function fmtMonto(n: number): string {
  const [ent, dec] = redondear(Math.abs(n)).toFixed(2).split(".");
  const conComas = ent.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${n < 0 ? "-" : ""}$${conComas}.${dec}`;
}

/** $1,234.56 MXN */
export function fmtMXN(n: number): string {
  return `${fmtMonto(n)} MXN`;
}

/** Parses AAAA-MM-DD by its numbers, so every engine reads the same day. */
function partes(iso: string | null | undefined): [number, number, number] | null {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mes < 1 || mes > 12 || d < 1 || d > 31) return null;
  return [a, mes, d];
}

/** "3 dic 2026" */
export function fmtFecha(iso: string | null | undefined): string | null {
  const p = partes(iso);
  return p ? `${p[2]} ${MESES[p[1] - 1]} ${p[0]}` : null;
}

/** "3 dic" */
export function fmtFechaCorta(iso: string | null | undefined): string | null {
  const p = partes(iso);
  return p ? `${p[2]} ${MESES[p[1] - 1]}` : null;
}

/** "10 de diciembre de 2026" for the letter. */
export function fmtFechaLarga(d: Date): string {
  return `${d.getDate()} de ${MESES_LARGOS[d.getMonth()]} de ${d.getFullYear()}`;
}
