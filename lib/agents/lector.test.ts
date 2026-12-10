import { describe, expect, it } from "vitest";
import type { Lector } from "../schemas";
import { normalizarLectura } from "./lector";

const base: Lector = {
  comercio: "Ferretería La Esperanza",
  rfc: null,
  fecha: "2026-12-03",
  total: 1240,
  moneda: "mxn",
  conceptos: [],
  metodoPago: null,
  folio: null,
  problema: "Me cobraron doble",
  tipoCaso: "cobro_duplicado",
  confianza: 1.4,
  camposIlegibles: [],
};

describe("normalizarLectura", () => {
  it("keeps a valid reading and clamps confianza", () => {
    const out = normalizarLectura(base);
    expect(out.fecha).toBe("2026-12-03");
    expect(out.moneda).toBe("MXN");
    expect(out.confianza).toBe(1);
    expect(out.camposIlegibles).toEqual([]);
  });

  it.each(["2026-02-30", "24 de mayo", "0024-05-24", "2026-5-24", "2026-13-01"])("drops the impossible date %s", (fecha) => {
    const out = normalizarLectura({ ...base, fecha });
    expect(out.fecha).toBeNull();
    expect(out.camposIlegibles).toContain("fecha");
  });

  it("drops a zero or negative total", () => {
    expect(normalizarLectura({ ...base, total: 0 }).total).toBeNull();
    expect(normalizarLectura({ ...base, total: -5 }).camposIlegibles).toContain("total");
  });
});
