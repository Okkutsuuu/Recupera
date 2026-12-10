import { z } from "zod";

export const TIPOS_CASO = [
  "cobro_duplicado",
  "producto_defectuoso",
  "vuelo",
  "suscripcion",
  "otro",
] as const;
export const TipoCaso = z.enum(TIPOS_CASO);
export type TipoCaso = z.infer<typeof TipoCaso>;

/**
 * What the Lector returns. Kept free of min/max constraints so the same schema
 * can be sent to Claude as a structured-output format; ranges are enforced in
 * code after parsing.
 */
export const LectorSchema = z.object({
  comercio: z.string().nullable().describe("Nombre del comercio tal como aparece"),
  rfc: z.string().nullable().describe("RFC del comercio si es visible"),
  fecha: z.string().nullable().describe("Fecha de la compra en formato ISO AAAA-MM-DD"),
  total: z.number().nullable().describe("Total pagado, en la moneda del ticket"),
  moneda: z.string().nullable().describe("Código de moneda, normalmente MXN"),
  conceptos: z
    .array(
      z.object({
        descripcion: z.string(),
        cantidad: z.number().nullable(),
        importe: z.number().nullable(),
      }),
    )
    .describe("Renglones del ticket"),
  metodoPago: z.string().nullable().describe("Efectivo, tarjeta de crédito, débito, etc."),
  folio: z.string().nullable().describe("Folio, número de ticket, orden o reserva"),
  problema: z.string().describe("El problema de la persona, redactado con claridad"),
  tipoCaso: TipoCaso,
  confianza: z.number().describe("Qué tan legible fue el documento, de 0 a 1"),
  camposIlegibles: z.array(z.string()).describe("Campos que no se pudieron leer"),
});
export type Lector = z.infer<typeof LectorSchema>;

export const AUTORIDADES = ["PROFECO", "CONDUSEF"] as const;

export const InvestigadorSchema = z.object({
  autoridad: z.enum(AUTORIDADES),
  reglas: z.array(z.string()),
  politicaEmpresa: z.object({ resumen: z.string(), url: z.string() }).nullable(),
  contacto: z
    .object({
      tipo: z.enum(["email", "formulario", "telefono", "otro"]),
      valor: z.string(),
      url: z.string(),
    })
    .nullable(),
  notas: z.string(),
});
export type Investigador = z.infer<typeof InvestigadorSchema>;

export const RedactorSchema = z.object({
  asunto: z.string().describe("Asunto del correo, corto y concreto"),
  cuerpo: z.string().describe("La carta completa, lista para enviar"),
});
export type Redactor = z.infer<typeof RedactorSchema>;
