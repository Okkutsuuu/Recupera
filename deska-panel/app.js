// Recupera as a Deska community panel. It calls the Recupera API on Vercel;
// the Anthropic key stays on the server. No storage, cookies, alerts or popups.

// Must match "network" in panel.json. Replace with your Vercel host.
const API = "https://recupera.vercel.app/api/recuperar";

// Outside Deska (a plain browser, for testing) the SDK is missing: use a stand-in.
const deska = window.deska ?? {
  ready: async () => {},
  setTitle: (t) => {
    document.title = t;
  },
  files: {
    save: async (blob, name) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    },
  },
};

const AGENTES = [
  { id: "lector", nombre: "Lector", hace: "Lee tu ticket" },
  { id: "investigador", nombre: "Investigador", hace: "Busca la política de la empresa y la ley" },
  { id: "calculador", nombre: "Calculador", hace: "Calcula cuánto te deben" },
  { id: "redactor", nombre: "Redactor", hace: "Escribe tu reclamo" },
];

const $ = (id) => document.getElementById(id);
const estado = { foto: null, resultado: null };

function mostrar(vista) {
  for (const v of ["vista-entrada", "vista-trabajo", "vista-resultado"]) $(v).hidden = v !== vista;
  window.scrollTo(0, 0);
}

function fmtMonto(n) {
  const [ent, dec] = (Math.round((Math.abs(n) + Number.EPSILON) * 100) / 100).toFixed(2).split(".");
  return `${n < 0 ? "-" : ""}$${ent.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${dec}`;
}

function actualizarBoton() {
  $("armar").disabled = !(estado.foto && $("problema").value.trim().length >= 3);
}

function error(mensaje) {
  $("error").textContent = mensaje ?? "";
  $("error").hidden = !mensaje;
}

/** At most 1600 px on the long side, JPEG 0.8. */
async function prepararFoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.8));
    if (!blob) throw new Error();
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function pintarPasos(pasos) {
  const ol = $("pasos");
  ol.replaceChildren(
    ...AGENTES.map((a, i) => {
      const p = pasos[a.id];
      const li = document.createElement("li");
      li.className = p.estado === "error" ? "error-paso" : p.estado;
      const marca = document.createElement("span");
      marca.className = "marca";
      marca.setAttribute("aria-hidden", "true");
      marca.textContent = p.estado === "listo" ? "✓" : p.estado === "error" ? "!" : p.estado === "trabajando" ? "" : String(i + 1);
      const texto = document.createElement("div");
      const nombre = document.createElement("strong");
      nombre.textContent = a.nombre;
      const linea = document.createElement("span");
      linea.textContent = p.mensaje || a.hace;
      texto.append(nombre, linea);
      li.append(marca, texto);
      return li;
    }),
  );
}

/** POSTs the case and calls onEvento for each Server-Sent Event. */
async function recuperarEnVivo(datos, onEvento, signal) {
  const res = await fetch(API, { method: "POST", body: datos, signal });
  if (!res.ok || !res.body) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.error ?? "No pudimos iniciar tu reclamo. Intenta de nuevo.");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let corte;
    while ((corte = buffer.indexOf("\n\n")) !== -1) {
      const bloque = buffer.slice(0, corte);
      buffer = buffer.slice(corte + 2);
      const data = bloque
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (data) onEvento(JSON.parse(data));
    }
  }
}

async function armar() {
  error(null);
  const pasos = Object.fromEntries(AGENTES.map((a) => [a.id, { estado: "esperando", mensaje: "" }]));
  pasos.lector = { estado: "trabajando", mensaje: "Subiendo tu foto…" };
  pintarPasos(pasos);
  mostrar("vista-trabajo");
  deska.setTitle("Recupera: trabajando…");

  const datos = new FormData();
  datos.append("image", estado.foto, "ticket.jpg");
  datos.append("problema", $("problema").value);
  datos.append("nombre", $("nombre").value);
  datos.append("correo", $("correo").value);

  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), 240_000);
  let final = null;
  let fallo = null;
  try {
    await recuperarEnVivo(
      datos,
      (e) => {
        if (e.tipo === "agente") {
          pasos[e.agente] = { estado: e.estado, mensaje: e.mensaje };
          pintarPasos(pasos);
        } else if (e.tipo === "final") final = e.resultado;
        else fallo = e.mensaje;
      },
      control.signal,
    );
  } catch (e) {
    fallo =
      e.name === "AbortError"
        ? "Tardó demasiado. Intenta de nuevo."
        : e instanceof TypeError
          ? "No pudimos conectar con Recupera. Revisa tu conexión."
          : e.message;
  } finally {
    clearTimeout(reloj);
  }

  if (final) {
    mostrarResultado(final);
  } else {
    deska.setTitle("Recupera");
    error(fallo ?? "Algo salió mal. Intenta de nuevo.");
    mostrar("vista-entrada");
  }
}

function mostrarResultado(r) {
  estado.resultado = r;
  const monto = r.calculo.montoReclamado;
  $("sello").hidden = monto == null;
  $("sin-monto").hidden = monto != null;
  if (monto != null) $("monto").textContent = fmtMonto(monto);
  $("formula").textContent = r.calculo.formula;
  $("asunto").textContent = `Asunto: ${r.carta.asunto}`;
  $("cuerpo").textContent = r.carta.cuerpo;
  const c = r.investigacion.contacto;
  $("contacto").textContent = c
    ? `Envíalo a: ${c.valor}`
    : "No encontramos un correo de la empresa; envíalo a su atención a clientes.";
  $("fuentes").replaceChildren(
    ...r.fuentes.map((f) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = f.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = f.titulo;
      li.append(a);
      return li;
    }),
  );
  $("aviso-copia").hidden = true;
  mostrar("vista-resultado");
  deska.setTitle(monto != null ? `Recupera: te deben ${fmtMonto(monto)}` : "Recupera: reclamo listo");
}

// ---- PDF (pdf-lib, loaded locally from vendor/) ----

const EXTRA_WINANSI = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
function aWinAnsi(t) {
  return [...t.normalize("NFC").replace(/\t/g, "    ")]
    .filter((c) => {
      const n = c.charCodeAt(0);
      return c === "\n" || (n >= 0x20 && n <= 0x7e) || (n >= 0xa0 && n <= 0xff) || EXTRA_WINANSI.has(c);
    })
    .join("");
}

function partir(texto, fuente, tam, max) {
  const lineas = [];
  let actual = "";
  for (const palabra of texto.split(/ +/)) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (fuente.widthOfTextAtSize(prueba, tam) <= max) {
      actual = prueba;
      continue;
    }
    if (actual) lineas.push(actual);
    let resto = palabra;
    while (fuente.widthOfTextAtSize(resto, tam) > max) {
      let corte = resto.length - 1;
      while (corte > 1 && fuente.widthOfTextAtSize(resto.slice(0, corte), tam) > max) corte--;
      lineas.push(resto.slice(0, corte));
      resto = resto.slice(corte);
    }
    actual = resto;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

async function cartaPdf(asunto, cuerpo) {
  const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
  const pdf = await PDFDocument.create();
  const fuente = await pdf.embedFont(StandardFonts.TimesRoman);
  const negrita = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const [ancho, alto, margen, tam] = [612, 792, 72, 11.5];
  const interlinea = tam * 1.45;
  const max = ancho - margen * 2;
  const tinta = rgb(0.1, 0.12, 0.2);
  let pagina = pdf.addPage([ancho, alto]);
  let y = alto - margen;
  for (const l of partir(`Asunto: ${aWinAnsi(asunto)}`, negrita, tam, max)) {
    pagina.drawText(l, { x: margen, y, size: tam, font: negrita, color: tinta });
    y -= interlinea;
  }
  y -= interlinea * 0.6;
  for (const parrafo of aWinAnsi(cuerpo).split("\n")) {
    if (!parrafo.trim()) {
      y -= interlinea * 0.6;
      continue;
    }
    for (const l of partir(parrafo, fuente, tam, max)) {
      if (y < margen) {
        pagina = pdf.addPage([ancho, alto]);
        y = alto - margen;
      }
      pagina.drawText(l, { x: margen, y, size: tam, font: fuente, color: tinta });
      y -= interlinea;
    }
  }
  return new Blob([await pdf.save()], { type: "application/pdf" });
}

function nombreArchivo(r) {
  const base = (r.lectura.comercio ?? "empresa")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `reclamo-${base || "empresa"}.pdf`;
}

// ---- Wiring ----

async function iniciar() {
  await deska.ready();
  deska.setTitle("Recupera");

  $("foto").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    error(null);
    try {
      estado.foto = await prepararFoto(file);
      const vista = $("foto-vista");
      if (vista.src) URL.revokeObjectURL(vista.src);
      vista.src = URL.createObjectURL(estado.foto);
      vista.hidden = false;
      $("foto-texto").textContent = "Cambiar foto";
    } catch {
      estado.foto = null;
      error("No pudimos abrir esa imagen. Usa una foto JPG o PNG.");
    }
    actualizarBoton();
  });

  $("problema").addEventListener("input", () => {
    for (const c of document.querySelectorAll(".chip")) c.setAttribute("aria-pressed", "false");
    actualizarBoton();
  });

  for (const chip of document.querySelectorAll(".chip")) {
    chip.setAttribute("aria-pressed", "false");
    chip.addEventListener("click", () => {
      $("problema").value = chip.textContent;
      for (const c of document.querySelectorAll(".chip")) c.setAttribute("aria-pressed", String(c === chip));
      actualizarBoton();
    });
  }

  $("armar").addEventListener("click", () => void armar());

  $("guardar-pdf").addEventListener("click", async () => {
    const r = estado.resultado;
    if (!r) return;
    const boton = $("guardar-pdf");
    boton.disabled = true;
    try {
      await deska.files.save(await cartaPdf(r.carta.asunto, r.carta.cuerpo), nombreArchivo(r));
    } catch {
      $("aviso-copia").textContent = "No se pudo guardar el PDF. Usa Copiar.";
      $("aviso-copia").hidden = false;
    } finally {
      boton.disabled = false;
    }
  });

  $("copiar").addEventListener("click", () => {
    const r = estado.resultado;
    if (!r) return;
    const texto = `Asunto: ${r.carta.asunto}\n\n${r.carta.cuerpo}`;
    const aviso = $("aviso-copia");
    const ok = () => {
      aviso.textContent = "Reclamo copiado.";
      aviso.hidden = false;
    };
    const seleccionar = () => {
      // Clipboard blocked by the sandbox: select the letter so it can be copied by hand.
      const rango = document.createRange();
      rango.selectNodeContents($("cuerpo"));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(rango);
      aviso.textContent = "Texto seleccionado: cópialo con ⌘C o Ctrl+C.";
      aviso.hidden = false;
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(texto).then(ok, seleccionar);
    else seleccionar();
  });

  $("otro").addEventListener("click", () => {
    estado.resultado = null;
    deska.setTitle("Recupera");
    mostrar("vista-entrada");
  });
}

void iniciar();
