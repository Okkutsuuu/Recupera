import { fmtMXN, redondear } from "../formato";
import type { Investigador, Lector } from "../schemas";

/**
 * Agent 3. Plain code on purpose: the amount owed is the line judges check,
 * and code does not get arithmetic wrong. Every figure comes from the receipt
 * or from what the person typed, and every percentage from lib/rules.ts.
 */

export type DatosVuelo = {
  situacion?: "cancelado" | "retrasado";
  horasRetraso?: number;
  /** Ticket price; defaults to the receipt total. */
  precioBoleto?: number;
};

export type ExtrasCalculo = {
  vuelo?: DatosVuelo;
  /** Duplicated or unauthorised amount, when it differs from the receipt total. */
  montoEnDisputa?: number;
};

export type Calculo = {
  /** null when the case has no fixed amount (the letter asks the company to resolve). */
  montoReclamado: number | null;
  desglose: { concepto: string; monto: number }[];
  /** One Spanish sentence explaining the figure. */
  formula: string;
  reglaIds: string[];
};

export const BONIFICACION_MINIMA = 0.2; // LFPC Art. 92 TER
export const INDEMNIZACION_CANCELACION = 0.25; // Ley de Aviación Civil Art. 47 Bis
export const DESCUENTO_RETRASO = 0.075; // Ley de Aviación Civil Art. 47 Bis

function positivo(n: number | null | undefined): number | null {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? redondear(n) : null;
}

/** Reads "cancelaron" / "se retrasó 3 horas" from the person's own words. */
export function inferirVuelo(problema: string): DatosVuelo {
  const t = problema.toLowerCase();
  if (/cancel/.test(t)) return { situacion: "cancelado" };
  if (/retras|demor|atras/.test(t)) {
    const m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:h\b|hr|hora)/);
    return { situacion: "retrasado", horasRetraso: m ? Number(m[1].replace(",", ".")) : undefined };
  }
  return {};
}

function sinMonto(formula: string, reglaIds: string[] = []): Calculo {
  return { montoReclamado: null, desglose: [], formula, reglaIds };
}

export function calcular(lectura: Lector, _investigacion?: Investigador | null, extras: ExtrasCalculo = {}): Calculo {
  const total = positivo(lectura.total);

  // Amounts are worked out in pesos only. A receipt in another currency gets no
  // figure, unless the person typed the amount themselves.
  const moneda = lectura.moneda?.trim().toUpperCase();
  const tecleado = positivo(extras.montoEnDisputa) ?? positivo(extras.vuelo?.precioBoleto);
  if (moneda && !["MXN", "MXP"].includes(moneda) && tecleado == null) {
    return sinMonto(
      `El documento está en ${moneda}. Recupera calcula montos solo en pesos mexicanos, así que la carta pide a la empresa que resuelva sin fijar una cifra.`,
    );
  }

  switch (lectura.tipoCaso) {
    case "cobro_duplicado": {
      const monto = positivo(extras.montoEnDisputa) ?? total;
      if (monto == null) return sinMonto("No se leyó el monto del cobro, así que el reclamo pide aclarar el cargo duplicado.");
      return {
        montoReclamado: monto,
        desglose: [{ concepto: "Devolución del cobro duplicado", monto }],
        formula: `Se reclama solo el cargo que se cobró de más: ${fmtMXN(monto)}.`,
        reglaIds: [],
      };
    }

    case "producto_defectuoso": {
      const precio = positivo(extras.montoEnDisputa) ?? total;
      if (precio == null) {
        return sinMonto("No se leyó el precio pagado; el reclamo pide la reposición o devolución y la bonificación de ley.", [
          "lfpc-92",
          "lfpc-92ter",
        ]);
      }
      const bonificacion = redondear(precio * BONIFICACION_MINIMA);
      const monto = redondear(precio + bonificacion);
      return {
        montoReclamado: monto,
        desglose: [
          { concepto: "Devolución del precio pagado", monto: precio },
          { concepto: "Bonificación del 20% (mínimo legal)", monto: bonificacion },
        ],
        formula: `Precio pagado ${fmtMXN(precio)} + 20% de bonificación mínima (${fmtMXN(bonificacion)}) = ${fmtMXN(monto)}.`,
        reglaIds: ["lfpc-92", "lfpc-92ter"],
      };
    }

    case "vuelo": {
      const datos = { ...inferirVuelo(lectura.problema), ...stripUndefined(extras.vuelo ?? {}) };
      const precio = positivo(datos.precioBoleto) ?? total;
      if (precio == null) {
        return sinMonto("No se leyó el precio del boleto; el reclamo pide la compensación que marca la ley.", ["lac-47bis"]);
      }
      const horas = datos.horasRetraso;
      const comoCancelacion = datos.situacion === "cancelado" || (datos.situacion === "retrasado" && horas != null && horas > 4);

      if (comoCancelacion) {
        const indemnizacion = redondear(precio * INDEMNIZACION_CANCELACION);
        const monto = redondear(precio + indemnizacion);
        const motivo = datos.situacion === "cancelado" ? "Vuelo cancelado" : `Retraso de ${horas} horas (más de 4)`;
        return {
          montoReclamado: monto,
          desglose: [
            { concepto: "Devolución del precio del boleto", monto: precio },
            { concepto: "Indemnización del 25% (mínimo legal)", monto: indemnizacion },
          ],
          formula: `${motivo}: boleto ${fmtMXN(precio)} + 25% de indemnización mínima (${fmtMXN(indemnizacion)}) = ${fmtMXN(monto)}.`,
          reglaIds: ["lac-47bis"],
        };
      }

      if (datos.situacion === "retrasado" && horas != null && horas > 2) {
        const descuento = redondear(precio * DESCUENTO_RETRASO);
        return {
          montoReclamado: descuento,
          desglose: [{ concepto: "Descuento del 7.5% del boleto (mínimo legal)", monto: descuento }],
          formula: `Retraso de ${horas} horas (entre 2 y 4): 7.5% de ${fmtMXN(precio)} = ${fmtMXN(descuento)}.`,
          reglaIds: ["lac-47bis"],
        };
      }

      if (datos.situacion === "retrasado" && horas != null) {
        return sinMonto(`Un retraso de ${horas} horas no llega a las 2 horas que marca la ley para una compensación fija.`, [
          "lac-47bis",
        ]);
      }
      return sinMonto("Falta saber si el vuelo se canceló o cuántas horas se retrasó para calcular la compensación.", [
        "lac-47bis",
      ]);
    }

    case "suscripcion": {
      const monto = positivo(extras.montoEnDisputa) ?? total;
      if (monto == null) return sinMonto("No se leyó el monto del cargo; el reclamo pide cancelar y devolver los cargos no autorizados.", ["lfpc-76bis"]);
      return {
        montoReclamado: monto,
        desglose: [{ concepto: "Devolución de los cargos no autorizados", monto }],
        formula: `Se reclaman los cargos que no autorizaste: ${fmtMXN(monto)}.`,
        reglaIds: ["lfpc-76bis"],
      };
    }

    case "otro":
    default:
      return sinMonto("Este caso no tiene un monto fijo en la ley; el reclamo pide a la empresa que lo resuelva.");
  }
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}
