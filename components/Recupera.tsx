"use client";

import { useEffect, useRef, useState } from "react";
import { recuperarEnVivo } from "@/lib/cliente";
import { DEMOS, type CasoDemo } from "@/lib/demos";
import { prepararFoto } from "@/lib/imagen";
import type { AgenteId, ResultadoFinal } from "@/lib/tipos";
import Resultado from "./Resultado";
import Trabajando, { pasosIniciales, type EstadoPaso } from "./Trabajando";
import { Boton, Marca, Pie, Sello } from "./ui";

type Paso = "inicio" | "que-paso" | "trabajando" | "resultado";
export type DatosVuelo = { situacion: "" | "cancelado" | "retrasado"; horas: string; precio: string };

const EJEMPLOS_PROBLEMA = [
  "Me cobraron doble",
  "El producto llegó roto",
  "Cancelaron mi vuelo",
  "Me cobran una suscripción que no autoricé",
];

const LS_NOMBRE = "recupera.nombre";
const LS_CORREO = "recupera.correo";
const LIMITE_MS = 240_000;

export const hablaDeVuelo = (t: string) => /vuelo|avi[oó]n|aerol[ií]nea|boleto de avi/i.test(t);

function leerLocal(clave: string) {
  try {
    return window.localStorage.getItem(clave) ?? "";
  } catch {
    return "";
  }
}
function guardarLocal(clave: string, valor: string) {
  try {
    window.localStorage.setItem(clave, valor);
  } catch {
    /* private mode or storage disabled: the field still works for this visit */
  }
}

export default function Recupera() {
  const [paso, setPaso] = useState<Paso>("inicio");
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [problema, setProblema] = useState("");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [vuelo, setVuelo] = useState<DatosVuelo>({ situacion: "", horas: "", precio: "" });
  const [pasos, setPasos] = useState<Record<AgenteId, EstadoPaso>>(pasosIniciales);
  const [resultado, setResultado] = useState<ResultadoFinal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preparando, setPreparando] = useState(false);
  const [eligiendo, setEligiendo] = useState(false);
  const [guardado, setGuardado] = useState<{ id: string; resultado: ResultadoFinal } | null>(null);
  const [mostrandoGuardado, setMostrandoGuardado] = useState(false);
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const control = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (foto) URL.revokeObjectURL(foto.url);
    };
  }, [foto]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [paso]);

  async function usarArchivo(file: Blob | undefined | null) {
    if (!file) return;
    setError(null);
    setPreparando(true);
    try {
      const blob = await prepararFoto(file);
      setFoto({ blob, url: URL.createObjectURL(blob) });
      setNombre((v) => v || leerLocal(LS_NOMBRE));
      setCorreo((v) => v || leerLocal(LS_CORREO));
      setPaso("que-paso");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No pudimos abrir esa foto.");
    } finally {
      setPreparando(false);
    }
  }

  async function probarEjemplo(demo: CasoDemo) {
    setError(null);
    setEligiendo(false);
    setPreparando(true);
    let blob: Blob;
    try {
      const res = await fetch(demo.imagen);
      if (!res.ok) throw new Error();
      blob = await prepararFoto(await res.blob());
    } catch {
      setError("No pudimos cargar el ejemplo. Intenta de nuevo.");
      setPreparando(false);
      return;
    }
    setPreparando(false);
    const nuevaFoto = { blob, url: URL.createObjectURL(blob) };
    const nuevoVuelo: DatosVuelo = {
      situacion: demo.vuelo?.situacion ?? "",
      horas: demo.vuelo?.horas ?? "",
      precio: demo.vuelo?.precio ?? "",
    };
    const n = nombre || leerLocal(LS_NOMBRE);
    const c = correo || leerLocal(LS_CORREO);
    setFoto(nuevaFoto);
    setProblema(demo.problema);
    setVuelo(nuevoVuelo);
    setNombre(n);
    setCorreo(c);
    void armarReclamo({ foto: nuevaFoto, problema: demo.problema, vuelo: nuevoVuelo, nombre: n, correo: c, demoId: demo.id });
  }

  async function armarReclamo(
    caso: {
      foto: { blob: Blob; url: string } | null;
      problema: string;
      vuelo: DatosVuelo;
      nombre: string;
      correo: string;
      demoId?: string;
    } = { foto, problema, vuelo, nombre, correo },
  ) {
    const { foto, problema, vuelo, nombre, correo, demoId } = caso;
    if (!foto) return;
    setError(null);
    setGuardado(null);
    setMostrandoGuardado(false);
    setResultado(null);
    setPasos(pasosIniciales());
    setPaso("trabajando");

    const datos = new FormData();
    datos.append("image", foto.blob, "ticket.jpg");
    datos.append("problema", problema);
    datos.append("nombre", nombre);
    datos.append("correo", correo);
    if (hablaDeVuelo(problema)) {
      datos.append("vueloSituacion", vuelo.situacion);
      datos.append("vueloHoras", vuelo.horas);
      datos.append("precioBoleto", vuelo.precio);
    }

    control.current?.abort();
    const c = new AbortController();
    control.current = c;
    const reloj = setTimeout(() => c.abort(), LIMITE_MS);
    let final: ResultadoFinal | null = null;
    let fallo: string | null = null;
    try {
      await recuperarEnVivo(
        datos,
        (e) => {
          if (e.tipo === "agente") setPasos((p) => ({ ...p, [e.agente]: { estado: e.estado, mensaje: e.mensaje } }));
          else if (e.tipo === "final") final = e.resultado;
          else fallo = e.mensaje;
        },
        c.signal,
      );
    } catch (e) {
      const abortado = e instanceof DOMException && e.name === "AbortError";
      fallo = abortado
        ? "Tardó demasiado. Revisa tu conexión e intenta de nuevo."
        : e instanceof TypeError
          ? "Se perdió la conexión. Revisa tu internet e intenta de nuevo."
          : (e as Error).message;
    } finally {
      clearTimeout(reloj);
    }
    if (c.signal.aborted && control.current !== c) return; // replaced by a newer run
    if (final) {
      setResultado(final);
      setPaso("resultado");
      if (demoId && process.env.NODE_ENV === "development") {
        // Keep this run as the demo's safety net (written to public/demo/<id>.json).
        void fetch("/api/demo/guardar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: demoId, resultado: final }),
        }).catch(() => {});
      }
    } else {
      setError(fallo ?? "Algo salió mal. Intenta de nuevo.");
      setPaso("que-paso");
      void ofrecerGuardado(demoId ?? "duplicado");
    }
  }

  /** After a failed live run, offer the saved result of that demo case, if one exists. */
  async function ofrecerGuardado(id: string) {
    try {
      const res = await fetch(`/demo/${id}.json`, { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      if (json?.resultado?.carta?.cuerpo) setGuardado({ id, resultado: json.resultado as ResultadoFinal });
    } catch {
      /* no saved example: the error message alone is shown */
    }
  }

  function reiniciar() {
    control.current?.abort();
    setFoto(null);
    setProblema("");
    setVuelo({ situacion: "", horas: "", precio: "" });
    setResultado(null);
    setGuardado(null);
    setMostrandoGuardado(false);
    setEligiendo(false);
    setError(null);
    setPaso("inicio");
  }

  return (
    <div className="pantalla mx-auto flex max-w-[34rem] flex-col">
      <Marca onInicio={reiniciar} />

      {/* Hidden inputs. capture opens the rear camera directly; the gallery one does not. */}
      <input
        ref={camara}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          void usarArchivo(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={galeria}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          void usarArchivo(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      <main className="flex flex-1 flex-col px-6">
        {paso === "inicio" && (
          <Inicio
            preparando={preparando}
            error={error}
            eligiendo={eligiendo}
            setEligiendo={setEligiendo}
            onFoto={() => camara.current?.click()}
            onGaleria={() => galeria.current?.click()}
            onEjemplo={probarEjemplo}
          />
        )}

        {paso === "que-paso" && foto && (
          <QuePaso
            fotoUrl={foto.url}
            problema={problema}
            setProblema={setProblema}
            vuelo={vuelo}
            setVuelo={setVuelo}
            nombre={nombre}
            setNombre={(v) => {
              setNombre(v);
              guardarLocal(LS_NOMBRE, v);
            }}
            correo={correo}
            setCorreo={(v) => {
              setCorreo(v);
              guardarLocal(LS_CORREO, v);
            }}
            error={error}
            hayGuardado={Boolean(guardado)}
            onVerGuardado={() => {
              setMostrandoGuardado(true);
              setPaso("resultado");
            }}
            onCambiarFoto={() => galeria.current?.click()}
            onContinuar={() => void armarReclamo()}
          />
        )}

        {paso === "trabajando" && <Trabajando pasos={pasos} />}

        {paso === "resultado" && mostrandoGuardado && guardado && (
          <Resultado resultado={guardado.resultado} guardado onOtro={reiniciar} />
        )}
        {paso === "resultado" && !mostrandoGuardado && resultado && <Resultado resultado={resultado} onOtro={reiniciar} />}
      </main>

      <Pie />
    </div>
  );
}

function Inicio(props: {
  preparando: boolean;
  error: string | null;
  eligiendo: boolean;
  setEligiendo: (v: boolean) => void;
  onFoto: () => void;
  onGaleria: () => void;
  onEjemplo: (demo: CasoDemo) => void;
}) {
  if (props.eligiendo) return <ElegirEjemplo onElegir={props.onEjemplo} onCancelar={() => props.setEligiendo(false)} />;
  return (
    <section className="flex flex-1 flex-col">
      <div className="pt-10">
        {/* 2.75rem, except on very narrow screens (small phones at high zoom), where it shrinks to fit "Recupera". */}
        <h1 className="font-serif text-[length:min(2.75rem,calc((100vw_-_3rem)/4.6))] font-semibold leading-[1.05] tracking-tight">
          Recupera tu dinero.
        </h1>
        <p className="mt-4 max-w-[26ch] text-xl text-grafito">
          Toma una foto de tu ticket o cobro y dinos qué pasó.
        </p>
      </div>

      <TicketMuestra />

      <div className="acciones mt-auto flex flex-col gap-3 pt-6">
        {props.error && <Aviso>{props.error}</Aviso>}
        <Boton onClick={props.onFoto} disabled={props.preparando}>
          <IconoCamara />
          {props.preparando ? "Preparando foto…" : "Tomar foto"}
        </Boton>
        <Boton variante="secundario" onClick={() => props.setEligiendo(true)} disabled={props.preparando}>
          Probar con un ejemplo
        </Boton>
        <button
          type="button"
          onClick={props.onGaleria}
          disabled={props.preparando}
          className="min-h-12 text-base font-semibold text-tinta underline decoration-2 underline-offset-4"
        >
          Elegir una foto que ya tengo
        </button>
      </div>
    </section>
  );
}

function ElegirEjemplo({ onElegir, onCancelar }: { onElegir: (d: CasoDemo) => void; onCancelar: () => void }) {
  return (
    <section className="flex flex-1 flex-col pt-8" aria-labelledby="titulo-ejemplos">
      <h1 id="titulo-ejemplos" className="font-serif text-3xl font-semibold">
        Elige un ejemplo
      </h1>
      <p className="mt-2 text-lg text-grafito">Los agentes lo procesan en vivo, igual que con tu foto.</p>
      <ul className="mt-6 flex flex-col gap-3">
        {DEMOS.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              onClick={() => onElegir(d)}
              className="chip flex w-full items-center gap-4 rounded-2xl border-2 border-renglon bg-white p-3 text-left"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- small static thumbnail */}
              <img src={d.imagen} alt="" width={56} height={72} className="h-[72px] w-14 shrink-0 rounded-md object-cover" />
              <span>
                <span className="block text-lg font-semibold">{d.titulo}</span>
                <span className="block text-base text-grafito">“{d.problema}”</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="acciones mt-auto pt-6">
        <Boton variante="secundario" onClick={onCancelar}>
          Volver
        </Boton>
      </div>
    </section>
  );
}

/** A small ticket with the stamp on it: shows what the app ends with. */
function TicketMuestra() {
  return (
    <div className="relative mx-auto mt-10 w-full max-w-[17rem]" aria-hidden>
      <div className="ticket rotate-[1.5deg] rounded-t-md px-5 pt-5 shadow-[0_1px_0_#d5dae3,0_8px_24px_rgba(27,47,107,0.08)]">
        <div className="mx-auto h-2.5 w-28 rounded bg-renglon" />
        <div className="mx-auto mt-2 h-2 w-20 rounded bg-renglon" />
        <div className="mt-5 space-y-2.5">
          {[0.62, 0.48, 0.55].map((w, i) => (
            <div key={i} className="flex justify-between">
              <div className="h-2 rounded bg-renglon" style={{ width: `${w * 100}%` }} />
              <div className="h-2 w-10 rounded bg-renglon" />
            </div>
          ))}
        </div>
        <div className="mt-5 flex justify-between border-t border-dashed border-grafito/40 pt-3 text-sm font-semibold text-grafito">
          <span>Total</span>
          <span>$1,240.00</span>
        </div>
      </div>
      <Sello className="absolute -right-2 top-[16%] bg-white/0 text-center">
        <span className="block text-sm font-semibold leading-none">Te deben</span>
        <span className="mt-1 block text-2xl font-bold leading-none tracking-tight">$620.00</span>
      </Sello>
    </div>
  );
}

function QuePaso(props: {
  fotoUrl: string;
  problema: string;
  setProblema: (v: string) => void;
  vuelo: DatosVuelo;
  setVuelo: (v: DatosVuelo) => void;
  nombre: string;
  setNombre: (v: string) => void;
  correo: string;
  setCorreo: (v: string) => void;
  error: string | null;
  hayGuardado: boolean;
  onVerGuardado: () => void;
  onCambiarFoto: () => void;
  onContinuar: () => void;
}) {
  const listo = props.problema.trim().length >= 3;
  return (
    <section className="flex flex-1 flex-col pt-8">
      <div className="flex items-start gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
        <img
          src={props.fotoUrl}
          alt="Tu foto"
          width={72}
          height={96}
          className="h-24 w-[4.5rem] shrink-0 rounded-lg border border-renglon bg-white object-cover"
        />
        <div>
          <p className="font-semibold">Foto lista</p>
          <button
            type="button"
            onClick={props.onCambiarFoto}
            className="mt-1 min-h-11 text-base text-tinta underline decoration-2 underline-offset-4"
          >
            Cambiar foto
          </button>
        </div>
      </div>

      <label htmlFor="problema" className="mt-8 font-serif text-2xl font-semibold">
        ¿Qué pasó?
      </label>
      <textarea
        id="problema"
        value={props.problema}
        onChange={(e) => props.setProblema(e.target.value)}
        rows={3}
        maxLength={600}
        placeholder="Cuéntalo en una línea, como se lo dirías a alguien."
        className="mt-3 w-full resize-none rounded-2xl border-2 border-renglon bg-white px-4 py-3 text-lg text-tinta placeholder:text-grafito/70 focus:border-tinta focus:outline-none"
      />
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Ejemplos">
        {EJEMPLOS_PROBLEMA.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => props.setProblema(t)}
            aria-pressed={props.problema === t}
            className="chip min-h-11 rounded-full border-2 border-renglon px-4 text-base text-tinta aria-pressed:border-tinta aria-pressed:bg-tinta aria-pressed:text-white"
          >
            {t}
          </button>
        ))}
      </div>

      {hablaDeVuelo(props.problema) && <CamposVuelo vuelo={props.vuelo} setVuelo={props.setVuelo} />}

      <fieldset className="mt-8">
        <legend className="font-semibold">Tus datos para firmar el reclamo</legend>
        <p className="text-base text-grafito">Solo se usan para escribir tu reclamo y se guardan únicamente en este teléfono.</p>
        <label htmlFor="nombre" className="mt-4 block text-base">
          Nombre completo
        </label>
        <input
          id="nombre"
          value={props.nombre}
          onChange={(e) => props.setNombre(e.target.value)}
          autoComplete="name"
          className="mt-1 min-h-13 w-full rounded-xl border-2 border-renglon bg-white px-4 text-lg focus:border-tinta focus:outline-none"
        />
        <label htmlFor="correo" className="mt-4 block text-base">
          Tu correo
        </label>
        <input
          id="correo"
          type="email"
          inputMode="email"
          value={props.correo}
          onChange={(e) => props.setCorreo(e.target.value)}
          autoComplete="email"
          autoCapitalize="none"
          className="mt-1 min-h-13 w-full rounded-xl border-2 border-renglon bg-white px-4 text-lg focus:border-tinta focus:outline-none"
        />
      </fieldset>

      <div className="acciones mt-auto flex flex-col gap-3 pt-8">
        {props.error && <Aviso>{props.error}</Aviso>}
        {props.error && props.hayGuardado && (
          <Boton variante="secundario" onClick={props.onVerGuardado}>
            Ver el ejemplo guardado
          </Boton>
        )}
        <Boton onClick={props.onContinuar} disabled={!listo}>
          {props.error ? "Intentar de nuevo" : "Armar mi reclamo"}
        </Boton>
        {!listo && <p className="text-center text-base text-grafito">Escribe qué pasó para continuar.</p>}
      </div>
    </section>
  );
}

function CamposVuelo({ vuelo, setVuelo }: { vuelo: DatosVuelo; setVuelo: (v: DatosVuelo) => void }) {
  const opcion = (valor: DatosVuelo["situacion"], texto: string) => (
    <button
      type="button"
      aria-pressed={vuelo.situacion === valor}
      onClick={() => setVuelo({ ...vuelo, situacion: valor })}
      className="chip min-h-12 flex-1 rounded-xl border-2 border-renglon px-3 text-base text-tinta aria-pressed:border-tinta aria-pressed:bg-tinta aria-pressed:text-white"
    >
      {texto}
    </button>
  );
  return (
    <fieldset className="mt-8">
      <legend className="font-semibold">¿Qué pasó con el vuelo?</legend>
      <div className="mt-2 flex gap-2">
        {opcion("cancelado", "Lo cancelaron")}
        {opcion("retrasado", "Se retrasó")}
      </div>
      {vuelo.situacion === "retrasado" && (
        <>
          <label htmlFor="horas" className="mt-4 block text-base">
            ¿Cuántas horas de retraso?
          </label>
          <input
            id="horas"
            inputMode="decimal"
            value={vuelo.horas}
            onChange={(e) => setVuelo({ ...vuelo, horas: e.target.value })}
            className="mt-1 min-h-13 w-32 rounded-xl border-2 border-renglon bg-white px-4 text-lg focus:border-tinta focus:outline-none"
          />
        </>
      )}
      <label htmlFor="precio" className="mt-4 block text-base">
        Precio del boleto <span className="text-grafito">(si es distinto al total del ticket)</span>
      </label>
      <input
        id="precio"
        inputMode="decimal"
        value={vuelo.precio}
        onChange={(e) => setVuelo({ ...vuelo, precio: e.target.value })}
        placeholder="$"
        className="mt-1 min-h-13 w-44 rounded-xl border-2 border-renglon bg-white px-4 text-lg focus:border-tinta focus:outline-none"
      />
    </fieldset>
  );
}

export function Aviso({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-xl border-2 border-alerta/30 bg-white px-4 py-3 text-base text-alerta">
      {children}
    </p>
  );
}

function IconoCamara() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.2-1.8A1.5 1.5 0 0 1 10.55 3.5h2.9a1.5 1.5 0 0 1 1.25.7L15.9 6h1.6A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-8Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="12.5" r="3.5" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}
