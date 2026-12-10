import { describe, expect, it } from "vitest";
import type { Lector } from "../schemas";
import { depurar, resultadoSinBusqueda } from "./investigador";

const base: Lector = {
  comercio: "Comercio",
  rfc: null,
  fecha: null,
  total: 100,
  moneda: "MXN",
  conceptos: [],
  metodoPago: null,
  folio: null,
  problema: "El producto llegó roto",
  tipoCaso: "producto_defectuoso",
  confianza: 1,
  camposIlegibles: [],
};

describe("depurar", () => {
  it("drops rule ids that do not exist or do not fit the case", () => {
    const r = depurar(base, {
      autoridad: "PROFECO",
      reglas: ["lfpc-92", "lac-47bis", "inventada-1", "lfpc-92"],
      politicaEmpresa: null,
      contacto: null,
      notas: "",
    });
    expect(r.reglas).toEqual(["lfpc-92"]);
  });

  it("drops company facts without a URL and emails that are not emails", () => {
    const r = depurar(base, {
      autoridad: "PROFECO",
      reglas: ["lfpc-92"],
      politicaEmpresa: { resumen: "30 días", url: "no es url" },
      contacto: { tipo: "email", valor: "escribenos", url: "https://x.mx/contacto" },
      notas: "",
    });
    expect(r.politicaEmpresa).toBeNull();
    expect(r.contacto).toBeNull();
  });

  it("keeps sourced facts", () => {
    const r = depurar(base, {
      autoridad: "PROFECO",
      reglas: ["lfpc-92"],
      politicaEmpresa: { resumen: "30 días", url: "https://x.mx/devoluciones" },
      contacto: { tipo: "email", valor: " ayuda@x.mx ", url: "https://x.mx/contacto" },
      notas: " ok ",
    });
    expect(r.politicaEmpresa?.url).toBe("https://x.mx/devoluciones");
    expect(r.contacto?.valor).toBe("ayuda@x.mx");
    expect(r.notas).toBe("ok");
  });

  it("adds the CONDUSEF rule when CONDUSEF is the authority", () => {
    const r = depurar({ ...base, tipoCaso: "cobro_duplicado" }, {
      autoridad: "CONDUSEF",
      reglas: ["lfpc-14"],
      politicaEmpresa: null,
      contacto: null,
      notas: "",
    });
    expect(r.reglas).toContain("condusef");
  });
});

describe("resultadoSinBusqueda", () => {
  it("falls back to the law for the case with no company facts", () => {
    const r = resultadoSinBusqueda({ ...base, tipoCaso: "vuelo" }, "sin tiempo");
    expect(r.reglas).toContain("lac-47bis");
    expect(r.reglas).not.toContain("condusef");
    expect(r.contacto).toBeNull();
  });
});
