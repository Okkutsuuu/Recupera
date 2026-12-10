/**
 * The three demo cases. Replace the images in public/demo/ with your own
 * receipts (card digits and address covered) and keep the same file names.
 * After a successful live run in development, the full result is saved to
 * public/demo/<id>.json and offered as "Ejemplo guardado" if a live run fails.
 */
export type CasoDemo = {
  id: "duplicado" | "defectuoso" | "vuelo";
  titulo: string;
  problema: string;
  imagen: string;
  vuelo?: { situacion: "cancelado" | "retrasado"; horas?: string; precio?: string };
};

export const DEMOS: CasoDemo[] = [
  {
    id: "duplicado",
    titulo: "Un cobro doble en una tienda",
    problema: "Me cobraron doble la misma compra en mi tarjeta de débito",
    imagen: "/demo/duplicado.jpg",
  },
  {
    id: "defectuoso",
    titulo: "Un aparato que llegó roto",
    problema: "La licuadora llegó rota y no enciende",
    imagen: "/demo/defectuoso.jpg",
  },
  {
    id: "vuelo",
    titulo: "Un vuelo cancelado",
    problema: "Cancelaron mi vuelo a Cancún",
    imagen: "/demo/vuelo.jpg",
    vuelo: { situacion: "cancelado" },
  },
];

export function esDemoId(id: string): id is CasoDemo["id"] {
  return DEMOS.some((d) => d.id === id);
}
