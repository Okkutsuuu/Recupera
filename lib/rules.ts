import type { TipoCaso } from "./schemas";

/**
 * The only legal claims Recupera makes. Hand-checked; see the build plan's
 * "Consumer law facts" table for how each one was verified. Agents cite these
 * by id and never write legal claims of their own.
 *
 * Do not add rules here without reading the source text first.
 */
export type Regla = {
  id: string;
  tipoCaso: TipoCaso[];
  /** What the rule says, in plain Spanish. */
  resumen: string;
  /** How the letter cites it. */
  articulo: string;
  fuenteUrl: string;
};

const TODOS: TipoCaso[] = ["cobro_duplicado", "producto_defectuoso", "vuelo", "suscripcion", "otro"];
const LFPC_PDF = "https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPC.pdf";

export const REGLAS = [
  {
    id: "lfpc-92",
    tipoCaso: ["producto_defectuoso"],
    resumen:
      "Si un producto no cumple en cantidad, calidad, marca o las especificaciones anunciadas, o si la reparación en garantía no funciona, el consumidor elige entre la reposición o la devolución de lo pagado y, en todos los casos, recibe una bonificación. La devolución se hace por el mismo medio de pago, salvo que el consumidor acepte otro.",
    articulo: "Artículo 92 de la Ley Federal de Protección al Consumidor",
    fuenteUrl: "https://mley.mx/LFPC/articulo/92/",
  },
  {
    id: "lfpc-92ter",
    tipoCaso: ["producto_defectuoso"],
    resumen:
      "La bonificación no podrá ser menor al veinte por ciento del precio pagado, sin perjuicio de la indemnización por daños y perjuicios.",
    articulo: "Artículo 92 TER de la Ley Federal de Protección al Consumidor",
    fuenteUrl: "https://mley.mx/LFPC/articulo/92-ter/",
  },
  {
    id: "lfpc-7bis",
    tipoCaso: ["cobro_duplicado", "otro"],
    resumen: "El proveedor debe mostrar de forma notoria y visible el monto total a pagar.",
    articulo: "Artículo 7 BIS de la Ley Federal de Protección al Consumidor",
    fuenteUrl: LFPC_PDF,
  },
  {
    id: "lfpc-76bis",
    tipoCaso: ["suscripcion"],
    resumen:
      "En compras por medios electrónicos, los cargos recurrentes automáticos requieren el consentimiento expreso e informado del consumidor; las renovaciones deben avisarse con al menos 5 días naturales de anticipación, con opción de cancelar sin penalización; y el proveedor debe permitir cancelar de inmediato un servicio, suscripción o membresía.",
    articulo: "Artículo 76 BIS, fracciones VIII y IX, de la Ley Federal de Protección al Consumidor",
    fuenteUrl: LFPC_PDF,
  },
  {
    id: "lfpc-14",
    tipoCaso: TODOS,
    resumen:
      "Los derechos y obligaciones que establece la ley prescriben en un año, salvo que la propia ley fije otro plazo.",
    articulo: "Artículo 14 de la Ley Federal de Protección al Consumidor",
    fuenteUrl: LFPC_PDF,
  },
  {
    id: "lfpc-99",
    tipoCaso: TODOS,
    resumen:
      "La PROFECO recibe quejas por escrito, de forma oral, por teléfono, por medios electrónicos o por cualquier otro medio. La queja indica el nombre y domicilio del consumidor, describe el producto o servicio y los hechos, señala al proveedor y su domicilio, y dice cómo quiere el consumidor que se resuelva.",
    articulo: "Artículo 99 de la Ley Federal de Protección al Consumidor",
    fuenteUrl: "https://mley.mx/LFPC/articulo/99/",
  },
  {
    id: "lac-47bis",
    tipoCaso: ["vuelo"],
    resumen:
      "Si el vuelo se retrasa más de 2 y menos de 4 horas, la aerolínea debe dar un descuento de al menos 7.5% del precio del boleto. Si la aerolínea cancela el vuelo, el pasajero elige entre la devolución del precio, un vuelo sustituto o viajar en una fecha posterior, y en caso de devolución o fecha posterior recibe una indemnización de al menos 25% del precio del boleto. Los retrasos de más de 4 horas reciben las mismas opciones que una cancelación.",
    articulo: "Artículo 47 Bis de la Ley de Aviación Civil",
    fuenteUrl: "https://sdv.com.mx/compendio/ley-de-aviacion-civil/articulo-47-bis/",
  },
  {
    id: "concilianet",
    tipoCaso: TODOS,
    resumen:
      "Concilianet es la conciliación en línea de la PROFECO y solo funciona con empresas registradas; con las demás, la queja se presenta en la oficina de la PROFECO más cercana.",
    articulo: "Concilianet (PROFECO)",
    fuenteUrl: "https://concilianet.profeco.gob.mx/",
  },
  {
    id: "condusef",
    tipoCaso: ["cobro_duplicado", "suscripcion", "otro"],
    resumen:
      "Las aclaraciones de cargos con el banco o la tarjeta que el banco no resuelve corresponden a la CONDUSEF, no a la PROFECO.",
    articulo: "Ley de Protección y Defensa al Usuario de Servicios Financieros (CONDUSEF)",
    fuenteUrl: "https://www.diputados.gob.mx/LeyesBiblio/ref/lpdusf.htm",
  },
] as const satisfies readonly Regla[];

export type ReglaId = (typeof REGLAS)[number]["id"];
export const REGLA_IDS = REGLAS.map((r) => r.id) as [ReglaId, ...ReglaId[]];

export function reglaPorId(id: string): Regla | undefined {
  return (REGLAS as readonly Regla[]).find((r) => r.id === id);
}

/** Rules that can apply to a case type. CONDUSEF only when it is the authority. */
export function reglasPara(tipo: TipoCaso, autoridad: "PROFECO" | "CONDUSEF" = "PROFECO"): Regla[] {
  return (REGLAS as readonly Regla[]).filter(
    (r) => r.tipoCaso.includes(tipo) && (r.id !== "condusef" || autoridad === "CONDUSEF"),
  );
}
