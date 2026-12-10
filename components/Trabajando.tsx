"use client";

import type { AgenteId } from "@/lib/tipos";

export type EstadoPaso = { estado: "esperando" | "trabajando" | "listo" | "error"; mensaje: string };

export const AGENTES: { id: AgenteId; nombre: string; hace: string }[] = [
  { id: "lector", nombre: "Lector", hace: "Lee tu ticket" },
  { id: "investigador", nombre: "Investigador", hace: "Busca la política de la empresa y la ley" },
  { id: "calculador", nombre: "Calculador", hace: "Calcula cuánto te deben" },
  { id: "redactor", nombre: "Redactor", hace: "Escribe tu reclamo" },
];

export function pasosIniciales(): Record<AgenteId, EstadoPaso> {
  return {
    lector: { estado: "esperando", mensaje: "" },
    investigador: { estado: "esperando", mensaje: "" },
    calculador: { estado: "esperando", mensaje: "" },
    redactor: { estado: "esperando", mensaje: "" },
  };
}

/** The four agents as a real sequence: a numbered list with a line joining the steps. */
export default function Trabajando({ pasos: recibidos }: { pasos: Record<AgenteId, EstadoPaso> }) {
  // Before the first event arrives the photo is still uploading: show that on the first row.
  const conectando = AGENTES.every((a) => recibidos[a.id].estado === "esperando");
  const pasos = conectando
    ? { ...recibidos, lector: { estado: "trabajando" as const, mensaje: "Subiendo tu foto…" } }
    : recibidos;
  const actual = AGENTES.find((a) => pasos[a.id].estado === "trabajando");
  return (
    <section className="flex flex-1 flex-col pt-8" aria-labelledby="titulo-trabajando">
      <h1 id="titulo-trabajando" className="font-serif text-3xl font-semibold">
        Armando tu reclamo
      </h1>
      <p className="mt-2 text-lg text-grafito">Cuatro agentes trabajan en orden. Tarda menos de un minuto.</p>

      <ol className="mt-8" aria-live="polite">
        {AGENTES.map((a, i) => {
          const p = pasos[a.id];
          const ultimo = i === AGENTES.length - 1;
          return (
            <li key={a.id} className="relative flex gap-4 pb-7">
              {!ultimo && (
                <span
                  aria-hidden
                  className={`absolute left-[17px] top-10 h-[calc(100%-2.5rem)] w-0.5 ${
                    p.estado === "listo" ? "bg-listo" : "bg-renglon"
                  }`}
                />
              )}
              <Marcador estado={p.estado} numero={i + 1} />
              <div className="min-w-0 pt-1">
                <p className="text-lg font-semibold leading-tight">
                  {a.nombre}
                  <span className="sr-only">: {etiquetaEstado(p.estado)}</span>
                </p>
                <p
                  className={`mt-1 text-base ${
                    p.estado === "error" ? "text-alerta" : p.estado === "listo" ? "text-tinta" : "text-grafito"
                  }`}
                >
                  {p.mensaje || a.hace}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="assertive">
        {actual ? `${actual.nombre} trabajando` : ""}
      </p>
    </section>
  );
}

function etiquetaEstado(e: EstadoPaso["estado"]) {
  return { esperando: "en espera", trabajando: "trabajando", listo: "listo", error: "con error" }[e];
}

function Marcador({ estado, numero }: { estado: EstadoPaso["estado"]; numero: number }) {
  const base = "relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-bold";
  if (estado === "listo") {
    return (
      <span className={`${base} bg-listo text-white`} aria-hidden>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <path d="M4 9.5l3.2 3L14 5.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    );
  }
  if (estado === "error") {
    return (
      <span className={`${base} bg-alerta text-white`} aria-hidden>
        !
      </span>
    );
  }
  if (estado === "trabajando") {
    return (
      <span className={`${base} border-2 border-tinta bg-white text-tinta`} aria-hidden>
        <span className="girando absolute inset-[-2px] rounded-full border-2 border-transparent border-t-tinta" />
        {numero}
      </span>
    );
  }
  return (
    <span className={`${base} border-2 border-renglon bg-papel text-grafito`} aria-hidden>
      {numero}
    </span>
  );
}
