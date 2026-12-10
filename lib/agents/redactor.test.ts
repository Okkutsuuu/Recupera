import { describe, expect, it } from "vitest";
import { reglaPorId, type Regla } from "../rules";
import type { Lector } from "../schemas";
import { calcular } from "./calculador";
import { revisarCarta } from "./redactor";

const lectura: Lector = {
  comercio: "Electro Hogar",
  rfc: null,
  fecha: "2026-11-28",
  total: 1499,
  moneda: "MXN",
  conceptos: [{ descripcion: "Licuadora", cantidad: 1, importe: 1499 }],
  metodoPago: "Tarjeta",
  folio: "EH-1",
  problema: "La licuadora llegó rota",
  tipoCaso: "producto_defectuoso",
  confianza: 1,
  camposIlegibles: [],
};
const calculo = calcular(lectura);
const reglas = ["lfpc-92", "lfpc-92ter", "lfpc-99"].map((id) => reglaPorId(id) as Regla);
const relleno = " Texto de relleno para que la carta tenga una longitud realista.".repeat(4);

describe("revisarCarta", () => {
  it("accepts a letter that uses only given amounts and articles", () => {
    const cuerpo = `Solicito $1,499.00 MXN más $299.80 MXN, en total $1,798.80 MXN, conforme al artículo 92 y al artículo 92 TER.${relleno}`;
    expect(revisarCarta({ asunto: "Reclamo", cuerpo }, lectura, calculo, reglas)).toEqual([]);
  });

  it("flags an amount that is not in the inputs", () => {
    const cuerpo = `Solicito $2,000.00 MXN por daños.${relleno}`;
    expect(revisarCarta({ asunto: "Reclamo", cuerpo }, lectura, calculo, reglas)).toEqual([
      "monto no permitido: $2,000.00",
    ]);
  });

  it("flags an article that was not passed in", () => {
    const cuerpo = `Con fundamento en el artículo 10 BIS de la ley.${relleno}`;
    expect(revisarCarta({ asunto: "Reclamo", cuerpo }, lectura, calculo, reglas)).toEqual([
      "artículo no permitido: artículo 10 BIS",
    ]);
  });

  it("flags unfilled placeholders", () => {
    const cuerpo = `Folio [folio].${relleno}`;
    expect(revisarCarta({ asunto: "Reclamo", cuerpo }, lectura, calculo, reglas)).toContain(
      "la carta tiene marcadores sin llenar",
    );
  });
});
