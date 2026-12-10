"use client";

import { useEffect, useRef, useState } from "react";
import type { Lector } from "@/lib/schemas";
import { prepararFoto } from "@/lib/imagen";
import { Boton, Marca, Pie, Sello } from "./ui";
import { fmtFecha, fmtMonto } from "@/lib/formato";

type Paso = "inicio" | "que-paso" | "trabajando" | "resultado";

const EJEMPLOS_PROBLEMA = [
  "Me cobraron doble",
  "El producto llegó roto",
  "Cancelaron mi vuelo",
  "Me cobran una suscripción que no autoricé",
];

const LS_NOMBRE = "recupera.nombre";
const LS_CORREO = "recupera.correo";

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
  const [lectura, setLectura] = useState<Lector | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preparando, setPreparando] = useState(false);
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);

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

  async function probarEjemplo() {
    setError(null);
    setPreparando(true);
    try {
      const res = await fetch("/demo/duplicado.jpg");
      if (!res.ok) throw new Error();
      setProblema("Me cobraron doble");
      await usarArchivo(await res.blob());
    } catch {
      setError("No pudimos cargar el ejemplo. Intenta de nuevo.");
      setPreparando(false);
    }
  }

  async function revisar() {
    if (!foto) return;
    setError(null);
    setPaso("trabajando");
    const datos = new FormData();
    datos.append("image", foto.blob, "ticket.jpg");
    datos.append("problema", problema);
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), 60_000);
    try {
      const res = await fetch("/api/leer", { method: "POST", body: datos, signal: control.signal });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "No pudimos leer tu ticket.");
      setLectura(json as Lector);
      setPaso("resultado");
    } catch (e) {
      const abortado = e instanceof DOMException && e.name === "AbortError";
      setError(abortado ? "Tardó demasiado. Revisa tu conexión e intenta de nuevo." : (e as Error).message);
      setPaso("que-paso");
    } finally {
      clearTimeout(reloj);
    }
  }

  function reiniciar() {
    setFoto(null);
    setProblema("");
    setLectura(null);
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
            onCambiarFoto={() => galeria.current?.click()}
            onContinuar={revisar}
          />
        )}

        {paso === "trabajando" && (
          <section className="flex flex-1 flex-col justify-center gap-4 py-10" aria-live="polite">
            <h1 className="font-serif text-3xl font-semibold">Leyendo tu ticket…</h1>
            <div className="h-2 w-full overflow-hidden rounded-full bg-renglon">
              <div className="h-full w-1/3 animate-pulse rounded-full bg-tinta" />
            </div>
          </section>
        )}

        {paso === "resultado" && lectura && <TarjetaLectura lectura={lectura} onOtra={reiniciar} />}
      </main>

      <Pie />
    </div>
  );
}

function Inicio(props: {
  preparando: boolean;
  error: string | null;
  onFoto: () => void;
  onGaleria: () => void;
  onEjemplo: () => void;
}) {
  return (
    <section className="flex flex-1 flex-col">
      <div className="pt-10">
        <h1 className="font-serif text-[2.75rem] font-semibold leading-[1.05] tracking-tight">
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
        <Boton variante="secundario" onClick={props.onEjemplo} disabled={props.preparando}>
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
  nombre: string;
  setNombre: (v: string) => void;
  correo: string;
  setCorreo: (v: string) => void;
  error: string | null;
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

      <fieldset className="mt-8">
        <legend className="font-semibold">Tus datos para firmar el reclamo</legend>
        <p className="text-base text-grafito">Se quedan solo en este teléfono.</p>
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
        <Boton onClick={props.onContinuar} disabled={!listo}>
          Armar mi reclamo
        </Boton>
      </div>
    </section>
  );
}

function TarjetaLectura({ lectura, onOtra }: { lectura: Lector; onOtra: () => void }) {
  const filas: [string, string | null][] = [
    ["Comercio", lectura.comercio],
    ["Fecha", fmtFecha(lectura.fecha)],
    ["Total", lectura.total != null ? fmtMonto(lectura.total) : null],
    ["Pago", lectura.metodoPago],
    ["Folio", lectura.folio],
  ];
  return (
    <section className="flex flex-1 flex-col pt-8">
      <h1 className="font-serif text-3xl font-semibold">Esto leí de tu ticket</h1>
      <dl className="ticket mt-6 rounded-t-xl px-5 pt-4">
        {filas.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-b border-renglon py-3 last:border-0">
            <dt className="text-grafito">{k}</dt>
            <dd className="text-right font-semibold">{v ?? "No se lee"}</dd>
          </div>
        ))}
      </dl>
      {lectura.conceptos.length > 0 && (
        <ul className="mt-4 space-y-1 text-base text-grafito">
          {lectura.conceptos.map((c, i) => (
            <li key={i} className="flex justify-between gap-4">
              <span>
                {c.cantidad != null && c.cantidad !== 1 ? `${c.cantidad} × ` : ""}
                {c.descripcion}
              </span>
              <span>{c.importe != null ? fmtMonto(c.importe) : ""}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6 text-lg">{lectura.problema}</p>
      <div className="acciones mt-auto pt-8">
        <Boton variante="secundario" onClick={onOtra}>
          Empezar otro reclamo
        </Boton>
      </div>
    </section>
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
