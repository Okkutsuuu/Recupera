import { describe, expect, it } from "vitest";
import { fmtMXN } from "../formato";
import type { Lector } from "../schemas";
import { calcular, inferirVuelo } from "./calculador";

function lectura(parcial: Partial<Lector>): Lector {
  return {
    comercio: "Comercio de prueba",
    rfc: null,
    fecha: "2026-12-03",
    total: 1240,
    moneda: "MXN",
    conceptos: [],
    metodoPago: "Tarjeta de débito",
    folio: "123",
    problema: "",
    tipoCaso: "otro",
    confianza: 0.9,
    camposIlegibles: [],
    ...parcial,
  };
}

describe("formato", () => {
  it("formats pesos as $1,234.56 MXN", () => {
    expect(fmtMXN(1234.56)).toBe("$1,234.56 MXN");
    expect(fmtMXN(620)).toBe("$620.00 MXN");
    expect(fmtMXN(1000000)).toBe("$1,000,000.00 MXN");
    expect(fmtMXN(0.5)).toBe("$0.50 MXN");
  });
});

describe("cobro_duplicado", () => {
  it("claims the duplicated amount only, no bonificación", () => {
    const r = calcular(lectura({ tipoCaso: "cobro_duplicado", total: 1240 }));
    expect(r.montoReclamado).toBe(1240);
    expect(r.desglose).toEqual([{ concepto: "Devolución del cobro duplicado", monto: 1240 }]);
    expect(r.formula).toContain("$1,240.00 MXN");
  });

  it("uses the disputed amount when the person gives one", () => {
    const r = calcular(lectura({ tipoCaso: "cobro_duplicado", total: 1240 }), null, { montoEnDisputa: 620 });
    expect(r.montoReclamado).toBe(620);
  });

  it("has no amount when the total could not be read", () => {
    const r = calcular(lectura({ tipoCaso: "cobro_duplicado", total: null }));
    expect(r.montoReclamado).toBeNull();
    expect(r.desglose).toEqual([]);
  });
});

describe("producto_defectuoso", () => {
  it("refunds the price plus the 20% minimum bonificación, both lines shown", () => {
    const r = calcular(lectura({ tipoCaso: "producto_defectuoso", total: 1499 }));
    expect(r.desglose).toEqual([
      { concepto: "Devolución del precio pagado", monto: 1499 },
      { concepto: "Bonificación del 20% (mínimo legal)", monto: 299.8 },
    ]);
    expect(r.montoReclamado).toBe(1798.8);
    expect(r.reglaIds).toEqual(["lfpc-92", "lfpc-92ter"]);
    expect(r.formula).toBe(
      "Precio pagado $1,499.00 MXN + 20% de bonificación mínima ($299.80 MXN) = $1,798.80 MXN.",
    );
  });

  it("rounds to two decimals", () => {
    const r = calcular(lectura({ tipoCaso: "producto_defectuoso", total: 99.99 }));
    expect(r.desglose[1].monto).toBe(20); // 19.998
    expect(r.montoReclamado).toBe(119.99);
  });
});

describe("vuelo", () => {
  it("cancelled: ticket price + 25% minimum indemnity", () => {
    const r = calcular(lectura({ tipoCaso: "vuelo", total: 3200 }), null, { vuelo: { situacion: "cancelado" } });
    expect(r.desglose).toEqual([
      { concepto: "Devolución del precio del boleto", monto: 3200 },
      { concepto: "Indemnización del 25% (mínimo legal)", monto: 800 },
    ]);
    expect(r.montoReclamado).toBe(4000);
    expect(r.reglaIds).toEqual(["lac-47bis"]);
  });

  it("uses the ticket price the person typed over the receipt total", () => {
    const r = calcular(lectura({ tipoCaso: "vuelo", total: 3200 }), null, {
      vuelo: { situacion: "cancelado", precioBoleto: 2310 },
    });
    expect(r.montoReclamado).toBe(2887.5);
  });

  it("delayed 2 to 4 hours: at least 7.5% of the ticket", () => {
    const r = calcular(lectura({ tipoCaso: "vuelo", total: 3200 }), null, {
      vuelo: { situacion: "retrasado", horasRetraso: 3 },
    });
    expect(r.montoReclamado).toBe(240);
    expect(r.desglose).toEqual([{ concepto: "Descuento del 7.5% del boleto (mínimo legal)", monto: 240 }]);
  });

  it("delayed exactly 4 hours stays in the 7.5% band", () => {
    const r = calcular(lectura({ tipoCaso: "vuelo", total: 1000 }), null, {
      vuelo: { situacion: "retrasado", horasRetraso: 4 },
    });
    expect(r.montoReclamado).toBe(75);
  });

  it("delayed over 4 hours is treated as cancelled", () => {
    const r = calcular(lectura({ tipoCaso: "vuelo", total: 1000 }), null, {
      vuelo: { situacion: "retrasado", horasRetraso: 5 },
    });
    expect(r.montoReclamado).toBe(1250);
    expect(r.formula).toContain("más de 4");
  });

  it("delayed 2 hours or less has no fixed amount", () => {
    const r = calcular(lectura({ tipoCaso: "vuelo", total: 1000 }), null, {
      vuelo: { situacion: "retrasado", horasRetraso: 2 },
    });
    expect(r.montoReclamado).toBeNull();
  });

  it("reads 'cancelaron' from the person's own words", () => {
    const r = calcular(lectura({ tipoCaso: "vuelo", total: 3200, problema: "Cancelaron mi vuelo a Cancún" }));
    expect(r.montoReclamado).toBe(4000);
  });

  it("has no amount when it is unclear what happened to the flight", () => {
    const r = calcular(lectura({ tipoCaso: "vuelo", total: 3200, problema: "Problema con mi vuelo" }));
    expect(r.montoReclamado).toBeNull();
    expect(r.formula).toContain("Falta saber");
  });
});

describe("inferirVuelo", () => {
  it("reads delay hours", () => {
    expect(inferirVuelo("Mi vuelo se retrasó 3 horas")).toEqual({ situacion: "retrasado", horasRetraso: 3 });
    expect(inferirVuelo("Tuvo una demora de 2.5 hrs")).toEqual({ situacion: "retrasado", horasRetraso: 2.5 });
    expect(inferirVuelo("Se retrasó mucho")).toEqual({ situacion: "retrasado", horasRetraso: undefined });
  });
});

describe("suscripcion", () => {
  it("claims the unauthorised charges", () => {
    const r = calcular(lectura({ tipoCaso: "suscripcion", total: 199 }));
    expect(r.montoReclamado).toBe(199);
    expect(r.reglaIds).toEqual(["lfpc-76bis"]);
  });

  it("sums several charges when the person gives the total in dispute", () => {
    const r = calcular(lectura({ tipoCaso: "suscripcion", total: 199 }), null, { montoEnDisputa: 597 });
    expect(r.montoReclamado).toBe(597);
  });
});

describe("otro", () => {
  it("has no amount and asks the company to resolve", () => {
    const r = calcular(lectura({ tipoCaso: "otro", total: 500 }));
    expect(r.montoReclamado).toBeNull();
    expect(r.desglose).toEqual([]);
    expect(r.formula).toContain("resuelva");
  });
});

describe("moneda extranjera", () => {
  it("gives no amount for a receipt in euros", () => {
    const c = calcular(lectura({ moneda: "EUR", tipoCaso: "producto_defectuoso", total: 50 }));
    expect(c.montoReclamado).toBeNull();
    expect(c.formula).toContain("EUR");
  });
  it("uses the amount the person typed", () => {
    const c = calcular(lectura({ moneda: "USD", tipoCaso: "cobro_duplicado", total: 50 }), null, { montoEnDisputa: 900 });
    expect(c.montoReclamado).toBe(900);
  });
});
