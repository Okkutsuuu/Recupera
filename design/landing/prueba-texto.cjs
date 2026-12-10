// Hard text test: every viewport, DOM text inside the viewport and its boxes, dotted text not clipped
// (solid vs dotted pixel comparison), and the canvas-drawn amount and receipt inside the hero.
// usage (needs Playwright; screenshots go to ./prueba/):
//   node prueba-texto.cjs index.html [--anim]      landing page, reduced motion or full animation
//   node prueba-texto.cjs app.html                 app screen mockups
//   node prueba-texto.cjs http://localhost:3000/   the real app; SUBIR=samples/duplicado.jpg also checks the second screen
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const file = process.argv[2] || 'index.html';
const anim = process.argv.includes('--anim');
const phones = [[320, 568], [360, 640], [375, 667], [390, 844], [414, 896], [430, 932], [360, 560]];
const mids = [[600, 900], [744, 1133], [759, 700], [760, 700], [768, 1024], [820, 1180], [900, 600], [1024, 768], [1024, 600]];
const desks = [[1180, 820], [1280, 600], [1280, 720], [1366, 768], [1440, 700], [1440, 900], [1536, 864], [1728, 1117], [1920, 1080], [2560, 1440], [3440, 1440]];
const zooms = [[1440, 900, 1.5], [1440, 900, 2], [1440, 900, 3], [390, 844, 2]]; // browser zoom: CSS px shrink, dpr grows
const casos = [...phones, ...mids, ...desks].map(([w, h]) => [w, h, 1]).concat(zooms);
(async () => {
  const b = await chromium.launch();
  let fallos = 0;
  for (const [w0, h0, z] of casos) {
    const w = Math.round(w0 / z), h = Math.round(h0 / z);
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: (w0 < 760 ? 3 : 2) * (z > 1 ? z / (w0 < 760 ? 3 : 2) * 2 : 1) > 6 ? 6 : (w0 < 760 ? 3 : 2), reducedMotion: anim ? 'no-preference' : 'reduce', hasTouch: w0 < 760 });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(file.startsWith('http') ? file : 'file://' + __dirname + '/' + file);
    if (process.env.SUBIR) { await p.locator('input[type=file]').first().setInputFiles(process.env.SUBIR); await p.waitForTimeout(1200); }
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(anim ? 6500 : 900);
    const r = await p.evaluate(() => {
      const out = [], vw = innerWidth;
      if (document.documentElement.scrollWidth > vw + 0.5) out.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${vw}`);
      const recorta = (el) => { for (let a = el.parentElement; a; a = a.parentElement) { const s = getComputedStyle(a); if (s.overflowX !== 'visible' || s.overflowY !== 'visible') return a; } return null; };
      const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = tw.nextNode());) {
        if (!n.textContent.trim()) continue;
        const el = n.parentElement, cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('[aria-hidden=true]') || el.closest('script,style')) continue;
        if (cs.position === 'absolute' && parseFloat(cs.width) <= 1) continue; // visually hidden h1
        const rg = document.createRange(); rg.selectNodeContents(n);
        const t = n.textContent.trim().slice(0, 28);
        for (const q of rg.getClientRects()) {
          if (q.left < -0.5 || q.right > vw + 0.5) out.push(`text off screen "${t}" [${q.left.toFixed(0)}..${q.right.toFixed(0)}]`);
          const c = recorta(el);
          if (c && c !== document.documentElement && c !== document.body) {
            const k = c.getBoundingClientRect();
            if (q.left < k.left - 0.5 || q.right > k.right + 0.5 || q.top < k.top - 0.5 || q.bottom > k.bottom + 0.5) out.push(`text clipped by ${c.tagName}.${c.className} "${t}"`);
          }
        }
        if ((cs.overflow !== 'visible') && (el.scrollWidth > el.clientWidth + 1)) out.push(`text overflows its box "${t}"`);
      }
      // Canvas-drawn hero parts.
      const g = window.__heroGeometria && window.__heroGeometria();
      if (g) {
        const hero = document.getElementById('hero').getBoundingClientRect();
        const nav = document.querySelector('.nav').getBoundingClientRect();
        const tx = document.getElementById('heroTexto').getBoundingClientRect();
        const T = { x0: tx.left - hero.left, x1: tx.right - hero.left, y0: tx.top - hero.top, y1: tx.bottom - hero.top };
        const { recibo: Rc, monto: M } = g;
        const fuera = (a, nm) => { if (a.x0 < 0 || a.x1 > g.W || a.y0 < 0 || a.y1 > g.H) out.push(`${nm} outside the hero [${a.x0.toFixed(0)},${a.y0.toFixed(0)} – ${a.x1.toFixed(0)},${a.y1.toFixed(0)}] in ${g.W}x${g.H}`); };
        const cruza = (a, c) => a.x0 < c.x1 && c.x0 < a.x1 && a.y0 < c.y1 && c.y0 < a.y1;
        fuera(Rc, 'receipt'); fuera(M, 'amount'); fuera(T, 'hero text');
        if (g.montoToca) out.push('amount cut off on its sampling canvas');
        if (M.y0 < nav.bottom - hero.top) out.push(`amount under the nav (${M.y0.toFixed(0)} < ${(nav.bottom - hero.top).toFixed(0)})`);
        if (cruza(T, M)) out.push('hero text overlaps the amount');
        if (cruza(T, Rc)) out.push(`hero text overlaps the receipt T[${T.x0.toFixed(0)}..${T.x1.toFixed(0)}, ${T.y0.toFixed(0)}..${T.y1.toFixed(0)}] R[${Rc.x0.toFixed(0)}..${Rc.x1.toFixed(0)}, ${Rc.y0.toFixed(0)}..${Rc.y1.toFixed(0)}]`);
        if (cruza(M, Rc)) out.push('amount overlaps the receipt');
      }
      return out;
    });
    // Fixed bars: scroll through the page; any text passing under a see-through fixed bar is a collision.
    const choques = await p.evaluate(async () => {
      const fijos = [...document.querySelectorAll('body *')].filter(e => getComputedStyle(e).position === 'fixed');
      const out = [];
      const alto = document.documentElement.scrollHeight;
      for (let y = 0; y < alto; y += Math.max(120, innerHeight / 3)) {
        scrollTo(0, y); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        for (const f of fijos) {
          const bg = getComputedStyle(f).backgroundColor;
          if (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') continue;
          const fr = f.getBoundingClientRect();
          const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let n; (n = tw.nextNode());) {
            if (!n.textContent.trim() || f.contains(n) || n.parentElement.closest('[aria-hidden=true]')) continue;
            const cs = getComputedStyle(n.parentElement); if (cs.position === 'absolute' && parseFloat(cs.width) <= 1) continue;
            const rg = document.createRange(); rg.selectNodeContents(n);
            for (const q of rg.getClientRects()) if (q.top < fr.bottom && q.bottom > fr.top && q.left < fr.right && q.right > fr.left) { out.push(`text "${n.textContent.trim().slice(0, 24)}" shows through the fixed bar at scroll ${Math.round(y)}`); break; }
          }
        }
      }
      scrollTo(0, 0); await new Promise(r => setTimeout(r, 100));
      return [...new Set(out)].slice(0, 4);
    });
    r.push(...choques);
    // Dotted text: solid vs dotted screenshots of the whole page.
    await p.addStyleTag({ content: '*,*::before{animation-play-state:paused!important;transition:none!important}' });
    await p.waitForTimeout(50);
    const base = `prueba/${file.replace(/^https?:\/\/[^/]+\/?/, 'app-real').replace('.html', '')}-${w0}x${h0}${z > 1 ? '@' + z : ''}`;
    await p.screenshot({ path: base + '-d.png', fullPage: true });
    await p.addStyleTag({ content: '.puntos,.pasos li::before{background:none!important;color:#000!important;-webkit-text-fill-color:#000!important}' });
    await p.screenshot({ path: base + '-s.png', fullPage: true });
    let px = '';
    try { px = execFileSync('python3', ['-I', __dirname + '/recorte.py', base + '-s.png', base + '-d.png']).toString().trim(); } catch (e) { px = 'pixel check failed: ' + e.message; }
    const todo = [...r, ...(px ? px.split('\n') : []), ...errs.map(e => 'page error: ' + e)];
    if (todo.length) { fallos++; console.log(`✗ ${w0}x${h0}${z > 1 ? ' zoom ' + z * 100 + '%' : ''}`); for (const x of [...new Set(todo)].slice(0, 12)) console.log('    ' + x); }
    else console.log(`✓ ${w0}x${h0}${z > 1 ? ' zoom ' + z * 100 + '%' : ''}`);
    await ctx.close();
  }
  console.log(fallos ? `${fallos} of ${casos.length} viewports with problems` : `all ${casos.length} viewports clean`);
  await b.close();
})();
