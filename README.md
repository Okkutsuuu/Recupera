# Recupera

Recupera convierte la foto de un ticket y una línea ("me cobraron doble") en un reclamo formal listo para enviar a la empresa. Calcula cuánto te deben, con la fórmula a la vista, cita solo artículos de ley revisados a mano y te dice cómo seguir con la PROFECO si no te responden. Desde el celular: tomas la foto, escribes qué pasó y en menos de un minuto tienes el monto, la carta, un PDF y un correo listo para enviar.

Proyecto para el Deskathon ("Agentes para todos").

**Pruébalo:** [https://recupera.vercel.app](https://recupera.vercel.app) <!-- cambia por tu URL de Vercel -->

![Recupera en el celular](docs/recupera.gif) <!-- agrega aquí un GIF o captura -->

## Los cuatro agentes

Cada paso aparece en vivo en la pantalla "Armando tu reclamo".

| Agente | Qué hace | Con qué |
| --- | --- | --- |
| **Lector** | Lee la foto y extrae comercio, RFC, fecha, total, conceptos, forma de pago y folio. Clasifica el caso. Si un dato no se lee, lo deja vacío en vez de inventarlo. | Claude (`claude-opus-5-5`) con visión y salida estructurada (zod) |
| **Investigador** | Busca en la web la política de devoluciones o compensaciones de la empresa y su mejor contacto (correo, formulario o teléfono). Elige la autoridad (PROFECO o CONDUSEF) y las reglas que aplican, solo de `lib/rules.ts`. Cada dato de la empresa lleva la URL de donde salió. | Claude con `web_search` (máx. 4) y `web_fetch` (máx. 3), y una herramienta estricta para entregar el resultado. Límite de 45 s: si no termina, el reclamo sale con la ley y sin contacto. |
| **Calculador** | Calcula el monto reclamado y muestra la fórmula. | TypeScript sin IA (`lib/agents/calculador.ts`), con pruebas para cada caso |
| **Redactor** | Escribe la carta en español formal, en primera persona, con el monto, el desglose y los artículos. Una revisión automática rechaza la carta si menciona un monto o un artículo que no venía en sus datos. | Claude con salida estructurada |

Casos con monto: cobro duplicado (solo el monto duplicado), producto defectuoso (precio + 20% de bonificación mínima, art. 92 TER), vuelo cancelado o retrasado más de 4 horas (boleto + 25%), retraso de 2 a 4 horas (7.5% del boleto) y suscripción no autorizada (los cargos). Cualquier otro caso recibe una carta sin monto.

Todas las llamadas a Claude usan el respaldo del lado del servidor (`fallbacks: "default"`), así que si el modelo declina una solicitud, se repite en el modelo de respaldo en lugar de fallar.

## Correr en tu computadora

Necesitas Node 22 o posterior y una clave de API de Anthropic (créala en platform.claude.com).

```bash
npm install
cp .env.example .env.local   # y pon tu clave en ANTHROPIC_API_KEY
npm run dev                  # http://localhost:3000
```

Otros comandos:

```bash
npm test                     # pruebas del Calculador, el Investigador, el Redactor y el PDF
npm run test:lector          # corre el Lector sobre samples/duplicado.jpg
npm run test:lector -- samples/vuelo.jpg "Cancelaron mi vuelo"
```

En Vercel, agrega `ANTHROPIC_API_KEY` en Settings > Environment Variables. La ruta `/api/recuperar` pide hasta 300 s (`maxDuration`).

### Ejemplos y "Ejemplo guardado"

"Probar con un ejemplo" usa las fotos de `public/demo/` (`duplicado.jpg`, `defectuoso.jpg`, `vuelo.jpg`). Las que vienen son tickets ficticios; cámbialas por tus propios tickets con los datos de la tarjeta y tu domicilio tapados.

Cuando un ejemplo corre bien en desarrollo (`npm run dev`), el resultado completo se guarda en `public/demo/<caso>.json`. Haz commit de esos archivos. Si una corrida en vivo falla, la app ofrece ese resultado con la etiqueta "Ejemplo guardado".

## Fuentes legales

Recupera solo afirma lo que está en `lib/rules.ts`:

- Ley Federal de Protección al Consumidor, [art. 92](https://mley.mx/LFPC/articulo/92/), [art. 92 TER](https://mley.mx/LFPC/articulo/92-ter/), [art. 99](https://mley.mx/LFPC/articulo/99/), y arts. 7 BIS, 14 y 76 BIS fr. VIII y IX en el [texto oficial](https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPC.pdf).
- Ley de Aviación Civil, [art. 47 Bis](https://sdv.com.mx/compendio/ley-de-aviacion-civil/articulo-47-bis/).
- [Concilianet](https://concilianet.profeco.gob.mx/) de la PROFECO: solo funciona con empresas registradas.
- Las aclaraciones con bancos las atiende la CONDUSEF ([Ley de Protección y Defensa al Usuario de Servicios Financieros](https://www.diputados.gob.mx/LeyesBiblio/ref/lpdusf.htm)).

Los artículos 92, 92 TER y 99 se tomaron de copias del texto legal; conviene confirmarlos en el PDF oficial.

## Panel de Deska

Recupera también funciona como panel de la comunidad de Deska: eliges la foto, ves a los cuatro agentes trabajar y guardas el reclamo en PDF en tu espacio de trabajo. El panel llama a la API de Recupera en Vercel; la clave de API nunca sale del servidor.

Para instalarlo:

1. Instala Deska 1.26.0 o posterior.
2. Ve a Marketplace > Yours > My panels > Create a panel > Load a folder.
3. Elige la carpeta `deska-panel/` de este repositorio.

Si despliegas en otra URL, cambia el host en `deska-panel/panel.json` (`network`) y en `deska-panel/app.js` (`API`).

## Aviso

Recupera no es asesoría legal. Revisa el reclamo antes de enviarlo.

---

## English

Recupera turns a photo of a receipt plus one line ("they charged me twice") into a finished, formal complaint to the company, for consumers in Mexico. It works out the amount owed with the formula shown, cites only hand-checked legal articles, and gives the PROFECO route if the company doesn't answer.

Four agents run in order and the user watches each one live: the **Lector** reads the photo (Claude vision, structured output), the **Investigador** finds the company's policy and support contact on the web (Claude web search and web fetch) and picks the applicable rules from `lib/rules.ts`, the **Calculador** computes the amount in plain TypeScript, and the **Redactor** writes the letter in formal Spanish, which is then checked so it cannot mention an amount or article it wasn't given.

Run locally: `npm install`, put `ANTHROPIC_API_KEY` in `.env.local`, then `npm run dev`. Tests: `npm test`.

Deska panel: install Deska 1.26.0 or later, then Marketplace > Yours > My panels > Create a panel > Load a folder, and choose `deska-panel/` from this repo.

Recupera is not legal advice; the user reviews and sends the complaint.
