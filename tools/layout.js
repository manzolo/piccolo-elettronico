// Controllo da telefono: ogni pagina a 360 e 412 px, tema chiaro e scuro.
// Segnala lo scroll orizzontale e gli errori JavaScript.
// Uso: node layout.js [--shots cartella]   (con --shots salva anche le schermate)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const dir = path.resolve(__dirname, '..');
const si = process.argv.indexOf('--shots');
const shots = si >= 0 ? path.resolve(process.argv[si + 1]) : null;
(async () => {
  const b = await chromium.launch();
  let bad = 0;
  const pages = fs.readdirSync(dir).filter(f => f.endsWith('.html'));
  for (const f of pages) for (const width of [360, 412]) for (const scheme of ['light', 'dark']) {
    const p = await b.newPage({ viewport: { width, height: 800 }, deviceScaleFactor: 1, colorScheme: scheme });
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto('file://' + path.join(dir, f));
    await p.waitForTimeout(400);
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    const ok = sw <= width && !errs.length;
    if (!ok) bad++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${f.padEnd(30)} ${width} ${scheme.padEnd(5)} larghezza ${sw}${errs.length ? ' errori: ' + errs.join(' | ') : ''}`);
    if (shots) { fs.mkdirSync(shots, { recursive: true }); await p.screenshot({ path: path.join(shots, `${f.replace('.html', '')}-${width}-${scheme}.png`), fullPage: true }); }
    await p.close();
  }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
