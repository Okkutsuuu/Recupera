"use client";

import { useEffect, useState } from "react";
import { fmtMXN } from "@/lib/formato";
import { cartaPdf } from "@/lib/pdf";
import type { ResultadoFinal } from "@/lib/tipos";
import { Boton, Sello } from "./ui";

export function enlaceCorreo(para: string, asunto: string, cuerpo: string): string {
  const crlf = (s: string) => s.replace(/\r?\n/g, "\r\n");
  return `mailto:${encodeURIComponent(para).replace(/%40/g, "@")}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(crlf(cuerpo))}`;
}

function nombreArchivo(r: ResultadoFinal) {
  const base = (r.lectura.comercio ?? "empresa")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `reclamo-${base || "empresa"}.pdf`;
}

/** Copy inside the click handler, so Safari keeps the user gesture. */
function copiar(texto: string): Promise<void> {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(texto);
  return new Promise((ok, mal) => {
    const area = document.createElement("textarea");
    area.value = texto;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const hecho = document.execCommand("copy");
    area.remove();
    if (hecho) ok();
    else mal(new Error("copy failed"));
  });
}

export default function Resultado({
  resultado,
  guardado = false,
  onOtro,
}: {
  resultado: ResultadoFinal;
  guardado?: boolean;
  onOtro: () => void;
}) {
  const { calculo, carta, investigacion, lectura, fuentes } = resultado;
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<"si" | "error" | null>(null);

  // Build the PDF ahead of time so "Descargar PDF" is a plain link tap (Safari-safe).
  useEffect(() => {
    let url: string | null = null;
    let vivo = true;
    cartaPdf(carta.asunto, carta.cuerpo)
      .then((blob) => {
        if (!vivo) return;
        url = URL.createObjectURL(blob);
        setPdfUrl(url);
      })
      .catch(() => setPdfUrl(null));
    return () => {
      vivo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [carta.asunto, carta.cuerpo]);

  const correo = investigacion.contacto?.tipo === "email" ? investigacion.contacto.valor : "";
  const textoCompleto = `Asunto: ${carta.asunto}\n\n${carta.cuerpo}`;
  const esCondusef = investigacion.autoridad === "CONDUSEF";

  return (
    <section className="flex flex-1 flex-col pt-6" aria-labelledby="titulo-resultado">
      {guardado && (
        <p className="mb-4 rounded-xl border-2 border-sello/40 bg-white px-4 py-3 text-base text-sello">
          Ejemplo guardado: este resultado se generó antes y se muestra como muestra, no se hizo en vivo.
        </p>
      )}

      {calculo.montoReclamado != null ? (
        <div className="pt-2">
          <h1 id="titulo-resultado" className="sr-only">
            Te deben {fmtMXN(calculo.montoReclamado)}
          </h1>
          <Sello className="sello-entra ml-1">
            <span className="block text-lg font-semibold leading-none">Te deben</span>
            <span className="mt-1.5 block text-[2.6rem] font-bold leading-none tracking-tight tabular-nums">
              {fmtMXN(calculo.montoReclamado).replace(" MXN", "")}
            </span>
            <span className="mt-1 block text-sm font-semibold leading-none">pesos mexicanos</span>
          </Sello>
        </div>
      ) : (
        <h1 id="titulo-resultado" className="font-serif text-3xl font-semibold">
          Tu reclamo está listo
        </h1>
      )}

      <p className="mt-6 text-lg">{calculo.formula}</p>
      {calculo.desglose.length > 1 && (
        <dl className="mt-3 text-base">
          {calculo.desglose.map((d) => (
            <div key={d.concepto} className="flex justify-between gap-4 border-b border-renglon py-2">
              <dt className="text-grafito">{d.concepto}</dt>
              <dd className="font-semibold tabular-nums">{fmtMXN(d.monto)}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-8 flex flex-col gap-3">
        <a
          href={enlaceCorreo(correo, carta.asunto, carta.cuerpo)}
          className="boton-primario flex min-h-14 items-center justify-center rounded-2xl bg-tinta px-5 text-lg font-semibold text-white"
        >
          Enviar por correo
        </a>
        {correo ? (
          <p className="text-base text-grafito">
            Se abrirá tu correo con el reclamo dirigido a <span className="font-semibold text-tinta">{correo}</span>.
          </p>
        ) : (
          <p className="text-base text-grafito">
            No encontramos un correo de la empresa: escribe la dirección de atención a clientes al enviarlo.
            {investigacion.contacto?.tipo === "formulario" && (
              <>
                {" "}
                También puedes copiar el reclamo y pegarlo en{" "}
                <a href={investigacion.contacto.valor} target="_blank" rel="noopener noreferrer" className="font-semibold text-tinta underline underline-offset-4">
                  su formulario de contacto
                </a>
                .
              </>
            )}
            {investigacion.contacto?.tipo === "telefono" && <> Su teléfono de atención: {investigacion.contacto.valor}.</>}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          {pdfUrl ? (
            <a
              href={pdfUrl}
              download={nombreArchivo(resultado)}
              className="boton-secundario flex min-h-14 items-center justify-center rounded-2xl border-2 border-tinta px-3 text-lg font-semibold"
            >
              Descargar PDF
            </a>
          ) : (
            <Boton variante="secundario" disabled>
              Preparando PDF…
            </Boton>
          )}
          <Boton
            variante="secundario"
            onClick={() => {
              copiar(textoCompleto)
                .then(() => setCopiado("si"))
                .catch(() => setCopiado("error"));
            }}
          >
            {copiado === "si" ? "Copiado" : "Copiar"}
          </Boton>
        </div>
        <p className="sr-only" aria-live="polite">
          {copiado === "si" ? "Reclamo copiado" : copiado === "error" ? "No se pudo copiar" : ""}
        </p>
        {copiado === "error" && (
          <p className="text-base text-alerta">No se pudo copiar. Mantén presionado el texto de la carta para copiarlo.</p>
        )}
      </div>

      <article className="mt-10 rounded-sm bg-hoja px-5 py-6 shadow-[0_1px_0_#d5dae3,0_10px_30px_rgba(27,47,107,0.07)]">
        <p className="text-sm text-grafito">Asunto</p>
        <p className="font-semibold">{carta.asunto}</p>
        <div className="mt-5 whitespace-pre-wrap break-words font-serif text-[1.0625rem] leading-[1.7] text-[#1d2434]">
          {carta.cuerpo}
        </div>
      </article>

      {investigacion.notas && (
        <p className="mt-4 text-base text-grafito">
          <span className="font-semibold">Nota de la búsqueda:</span> {investigacion.notas}
        </p>
      )}

      {fuentes.length > 0 && (
        <section className="mt-10" aria-labelledby="titulo-fuentes">
          <h2 id="titulo-fuentes" className="font-serif text-xl font-semibold">
            De dónde sale cada dato
          </h2>
          <ul className="mt-3 space-y-2">
            {fuentes.map((f) => (
              <li key={f.url + f.titulo}>
                <a
                  href={f.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-base text-tinta underline decoration-renglon decoration-2 underline-offset-4"
                >
                  {f.titulo}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10 border-l-4 border-sello pl-4" aria-labelledby="titulo-si-no">
        <h2 id="titulo-si-no" className="font-serif text-xl font-semibold">
          Si no responden
        </h2>
        {esCondusef ? (
          <p className="mt-2 text-base">
            Las aclaraciones de cargos con tu banco o tarjeta que el banco no resuelve las atiende la CONDUSEF, no la
            PROFECO. Lleva este reclamo y tu estado de cuenta como prueba.
          </p>
        ) : (
          <>
            <p className="mt-2 text-base">
              Presenta una queja ante la PROFECO con este reclamo como prueba. Si{" "}
              {lectura.comercio ? <span className="font-semibold">{lectura.comercio}</span> : "la empresa"} está
              registrada en Concilianet, puedes hacerlo en línea; si no, en la oficina de la PROFECO más cercana.
            </p>
            <a
              href="https://concilianet.profeco.gob.mx/"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-11 items-center text-base font-semibold text-tinta underline underline-offset-4"
            >
              Abrir Concilianet
            </a>
          </>
        )}
      </section>

      <div className="acciones mt-10">
        <Boton variante="secundario" onClick={onOtro}>
          Empezar otro reclamo
        </Boton>
      </div>
    </section>
  );
}
