import { describe, expect, it } from "vitest";
import { aWinAnsi, cartaPdf } from "./pdf";

describe("pdf", () => {
  it("keeps Spanish characters and drops ones WinAnsi cannot encode", () => {
    expect(aWinAnsi("¿Señor Peña? ¡Sí! “Atención” — 5 días ✅ → ok")).toBe("¿Señor Peña? ¡Sí! “Atención” — 5 días   ok");
  });

  it("builds a multi-page letter with long words", async () => {
    const cuerpo = Array.from({ length: 80 }, (_, i) => `Párrafo ${i}: devolución de $1,240.00 MXN ✅`).join("\n\n") +
      "\nhttps://example.com/" + "a".repeat(300);
    const blob = await cartaPdf("Reclamo por cobro duplicado", cuerpo);
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(2000);
  });
});
