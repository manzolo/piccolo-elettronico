// Costruisce il PDF (una pagina per scheda, transistor in tre istantanee, i laboratori dei guasti,
// la tabella dei guasti del transistor) e il file HTML unico con tutte le pagine.
// Uso: node build.js   (rifà ../il-piccolo-elettronico.pdf e ../il-piccolo-elettronico.html)
// Serve pdfunite (poppler-utils) per cucire le pagine del PDF.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFileSync } = require('child_process');
const dir = path.resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'piccolo-elettronico-'));
console.log('pagine intermedie e istantanee in', tmp);
const W = 400;

const setRange = (id, val) => `(() => { const e = document.getElementById('${id}'); e.value = '${val}'; e.dispatchEvent(new Event('input', {bubbles:true})); })()`;
const snaps = [
  { file: 'resistor.html', js: [setRange('v', 9), 'setOhms(470)'] },
  { file: 'capacitor.html', js: ['setOhms(10000)', 'setFarads(100e-6)'], wait: 1000 },
  { file: 'inductor.html', js: ["document.getElementById('sw').click()"], wait: 4500, js2: ["document.getElementById('sw').click()"], wait2: 900 },
  { file: 'diode.html', js: [setRange('v', 0.7)] },
  { file: 'led.html', js: [setRange('v', 12), setRange('r', 500)] },
  { file: 'transistor.html', js: [setRange('vbe', 0.5)], tag: '0.5' },
  { file: 'transistor.html', js: [setRange('vbe', 0.7)], tag: '0.7' },
  { file: 'transistor.html', js: [setRange('vbe', 0.8)], tag: '0.8' },
  { file: 'transistor-faults.html', js: ["setSwitch(true)", "setFault('rb-open')", "setProbes(2, 3)"], tag: 'rb-open' },
  { file: '__fault-table', js: [] },
];
// gli altri laboratori dei guasti, ognuno con un guasto che si vede
const labs = {
  resistor: { js: ["setFault('r1-open')", 'setProbes(1, 2)'] },
  capacitor: { js: ['setProbes(3, 4)', "document.getElementById('switch').click()"], wait: 1500 },
  inductor: { js: ["setFault('diode-missing')", "document.getElementById('capture').click()"], wait: 4000 },
  diode: { js: ["setFault('d-open')", 'setProbes(3, 4)'] },
  led: { js: ["setFault('led-reversed')", 'setProbes(3, 4)'] },
};
for (const [f, s] of Object.entries(labs)) {
  if (fs.existsSync(path.join(dir, f + '-faults.html'))) snaps.push({ file: f + '-faults.html', ...s });
}
// Sezione 2, L'alimentazione: ogni scheda com'è all'apertura, ogni laboratorio col primo guasto del menu.
const firstFault = "(() => { const s = document.getElementById('fault'); if (s && s.options[1] && typeof setFault === 'function') setFault(s.options[1].value); })()";
for (const f of ['transformer', 'bridge-rectifier', 'zener', 'regulator-7805', 'fuse', 'ntc-varistor']) {
  if (fs.existsSync(path.join(dir, f + '.html'))) snaps.push({ file: f + '.html', js: [], wait: 1500 });
  if (fs.existsSync(path.join(dir, f + '-faults.html'))) snaps.push({ file: f + '-faults.html', js: [firstFault], wait: 1500 });
}
if (fs.existsSync(path.join(dir, 'power-supply-lab.html'))) snaps.push({ file: 'power-supply-lab.html', js: [firstFault], wait: 1500 });
// Sezione 3, Comandare: come la sezione 2.
for (const f of ['mosfet', 'pnp', 'relay', 'optocoupler', 'potentiometer']) {
  if (fs.existsSync(path.join(dir, f + '.html'))) snaps.push({ file: f + '.html', js: [], wait: 1500 });
  if (fs.existsSync(path.join(dir, f + '-faults.html'))) snaps.push({ file: f + '-faults.html', js: [firstFault], wait: 1500 });
}
if (fs.existsSync(path.join(dir, 'relay-lab.html'))) snaps.push({ file: 'relay-lab.html', js: [firstFault], wait: 1500 });
// Sezione 4, Il tempo e i segnali: come la sezione 2.
for (const f of ['timer-555', 'pwm', 'op-amp', 'crystal', 'buzzer-speaker']) {
  if (fs.existsSync(path.join(dir, f + '.html'))) snaps.push({ file: f + '.html', js: [], wait: 1500 });
  if (fs.existsSync(path.join(dir, f + '-faults.html'))) snaps.push({ file: f + '-faults.html', js: [firstFault], wait: 1500 });
}
if (fs.existsSync(path.join(dir, 'blinker-lab.html'))) snaps.push({ file: 'blinker-lab.html', js: [firstFault], wait: 1500 });

// Pagina «la tabella dei guasti», con le letture calcolate dal risolutore della pagina stessa.
async function faultTable(b) {
  const p = await b.newPage({ viewport: { width: W, height: 800 } });
  await p.goto('file://' + path.join(dir, 'transistor-faults.html'));
  const rows = await p.evaluate(() => {
    const out = [];
    setSwitch(true);
    for (const o of document.getElementById('fault').options) {
      setFault(o.value);
      const v = {};
      document.querySelectorAll('#key-table [data-key]').forEach(r => { v[r.dataset.key] = +r.dataset.volts; });
      out.push({ name: o.textContent, value: o.value, v, why: document.getElementById('fault-explanation').textContent });
    }
    return out;
  });
  await p.close();
  const ok = rows.find(r => r.value === 'ok').v;
  const cols = [['vbe', 'B–E', '3→6'], ['vled', 'LED', '5→4'], ['vrled', 'R LED', '1→5'], ['vrb', 'R base', '2→3'], ['vce', 'C–E', '4→6']];
  const fmt = x => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2).replace('.', ',');
  const blocks = rows.map(r => `<section><h2>${r.name}</h2><div class="g">${cols.map(([k, l, pts]) =>
    `<div class="${r.value !== 'ok' && Math.abs(r.v[k] - ok[k]) >= 0.3 ? 'hot' : ''}"><small>${l}<br>${pts}</small><b>${fmt(r.v[k])}</b></div>`).join('')}</div><p>${r.why}</p></section>`).join('');
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><style>
    body{margin:0;background:#f7f5ef;color:#252e32;font:14px/1.45 system-ui,-apple-system,Roboto,sans-serif}
    .page{padding:16px} h1{font-size:26px;margin:4px 0 4px;letter-spacing:-.02em} .lead{margin:0 0 6px;color:#596368}
    .rule{margin:10px 0 14px;padding:10px 12px;border-left:4px solid #28616b;background:#eaf0eb;font-weight:700}
    section{background:#fffefa;border:1px solid #d7d9d3;border-radius:12px;padding:10px 12px;margin:0 0 10px;break-inside:avoid}
    h2{font-size:15px;margin:0 0 6px} .g{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}
    .g div{background:#f3f1ea;border-radius:6px;padding:4px 2px;text-align:center} .g small{display:block;font-size:10px;color:#596368;line-height:1.2}
    .g b{font-size:15px;font-variant-numeric:tabular-nums} .g .hot{background:#ffe2c7;outline:2px solid #b94b0a}
    p{margin:6px 0 0;font-size:12.5px;color:#39464b}</style></head><body><div class="page">
    <h1>Guasti col transistor: le letture</h1>
    <p class="lead">5 V, comando chiuso, base con 10 kΩ, LED rosso con 150 Ω. Multimetro in volt DC (10 MΩ). Numeri in volt, dal risolutore della scheda. In arancio: scarto di almeno 0,3 V dal circuito sano.</p>
    <div class="rule">Dove il circuito è interrotto si trova tutta la tensione; sui pezzi sani, zero.</div>
    ${blocks}</div></body></html>`;
}

(async () => {
  const b = await chromium.launch();
  const parts = [];
  // copertina = indice
  const all = [{ file: 'index.html', js: [] }, ...snaps];
  let i = 0;
  for (const s of all) {
    const p = await b.newPage({ viewport: { width: W, height: 800 }, deviceScaleFactor: 1, colorScheme: 'light', reducedMotion: 'no-preference' });
    if (s.file === '__fault-table') {
      const f = path.join(tmp, 'fault-table.html');
      fs.writeFileSync(f, await faultTable(b));
      await p.goto('file://' + f);
    } else await p.goto('file://' + path.join(dir, s.file));
    for (const js of s.js) await p.evaluate(js);
    await p.waitForTimeout(s.wait || 700);
    for (const js of s.js2 || []) await p.evaluate(js);
    if (s.wait2) await p.waitForTimeout(s.wait2);
    // in stampa: niente link di navigazione, colori veri
    await p.addStyleTag({ content: '@media print { .topbar a, .page-nav, .lab-link { display:none !important } * { -webkit-print-color-adjust: exact; print-color-adjust: exact } }' });
    await p.emulateMedia({ media: 'print', colorScheme: 'light' });
    // nel PDF niente link: sarebbero indirizzi file:// della macchina che lo costruisce
    await p.evaluate(() => document.querySelectorAll('a[href]').forEach(x => x.removeAttribute('href')));
    // ferma le animazioni nello stato attuale
    await p.evaluate(() => { window.requestAnimationFrame = () => 0; });
    const h = await p.evaluate(() => document.documentElement.scrollHeight);
    const name = path.join(tmp, `pdf-${String(i).padStart(2, '0')}.pdf`);
    await p.pdf({ path: name, width: `${W}px`, height: `${h + 2}px`, printBackground: true, });
    await p.emulateMedia({ media: 'screen' });
    await p.screenshot({ path: path.join(tmp, `snap-${String(i).padStart(2, '0')}-${s.file.replace('.html', '')}${s.tag ? '-' + s.tag : ''}.png`), fullPage: true });
    parts.push(name);
    await p.close();
    i++;
  }
  await b.close();
  const out = path.join(dir, 'il-piccolo-elettronico.pdf');
  execFileSync('pdfunite', [...parts, out]);
  console.log('PDF', out, fs.statSync(out).size, 'byte');

  // File HTML unico: l'indice, le schede e i laboratori dentro un iframe, i link fra pagine cambiano la scheda mostrata.
  const pages = fs.readdirSync(dir).filter(f => f.endsWith('.html') && f !== 'il-piccolo-elettronico.html');
  // Nomi con cifre (regulator-7805.html) e rimandi con # (capacitor.html#discharge-title, #repair-title): il nome
  // cambia la scheda, il frammento si cerca dopo il caricamento; un # da solo scorre nella scheda stessa.
  const bridge = `<script>(function(){function go(id){var t=id&&document.getElementById(id);if(t)t.scrollIntoView();}document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;var m=/^([a-z0-9-]+\\.html)?(?:#([A-Za-z0-9_-]+))?$/.exec(a.getAttribute('href'));if(!m||(!m[1]&&!m[2]))return;e.preventDefault();if(!m[1]){go(m[2]);return;}parent.postMessage({go:m[1],frag:m[2]||''},'*');});window.addEventListener('message',function(e){if(e.data&&typeof e.data.scroll==='string')go(e.data.scroll);});})();<\/script>`;
  const docs = {};
  for (const f of pages) docs[f] = fs.readFileSync(path.join(dir, f), 'utf8').replace('</body>', bridge + '</body>');
  const html = `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Il piccolo elettronico</title>
<style>
  html, body { margin: 0; height: 100%; background: #f7f5ef; }
  @media (prefers-color-scheme: dark) { html, body { background: #171d20; } }
  iframe { display: block; border: 0; width: 100%; height: 100%; }
</style>
</head>
<body>
<iframe id="view" title="Il piccolo elettronico"></iframe>
<script>
  var DOCS = ${JSON.stringify(docs).replace(/<\//g, '<\\/')};
  var view = document.getElementById('view');
  var pending = '';
  function show(name, frag) {
    if (!DOCS[name]) { name = 'index.html'; frag = ''; }
    pending = frag || '';
    view.srcdoc = DOCS[name];
    try { history.replaceState(null, '', '#' + name.replace('.html', '') + (pending ? ':' + pending : '')); } catch (e) {}
  }
  view.addEventListener('load', function () { if (pending) view.contentWindow.postMessage({ scroll: pending }, '*'); pending = ''; });
  window.addEventListener('message', function (e) { if (e.data && e.data.go) show(e.data.go, e.data.frag); });
  var start = (location.hash.slice(1) || 'index').split(':');
  show(start[0] + '.html', start[1]);
</script>
</body>
</html>
`;
  const one = path.join(dir, 'il-piccolo-elettronico.html');
  fs.writeFileSync(one, html);
  console.log('HTML unico', one, html.length, 'byte');
})();
