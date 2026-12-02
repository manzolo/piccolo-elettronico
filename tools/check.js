// Controllo dei numeri mostrati nelle schede, nei casi noti.
// Uso: node check.js [scheda.html] [--dir cartella]
//   senza argomenti controlla tutte le schede della cartella sopra a tools/.
const { chromium } = require('playwright');
const path = require('path');
const args = process.argv.slice(2);
const di = args.indexOf('--dir');
const dir = di >= 0 ? path.resolve(args[di + 1]) : path.resolve(__dirname, '..');
const only = args.find((a, i) => a.endsWith('.html') && args[i - 1] !== '--dir');

// "19,1 mA" -> 0.0191 ; "1,9 µA" -> 1.9e-6 ; "1,0 s" -> 1 ; "47 ms" -> 0.047 ; "1200 V" -> 1200
function parseShown(txt) {
  const m = txt.replace(/ | /g, ' ').match(/(-?[\d.]+(?:,\d+)?)\s*(µA|uA|mA|A|ms|s|kV|mV|V)\b/);
  if (!m) return NaN;
  const n = parseFloat(m[1].replace(/\./g, '').replace(',', '.'));
  return n * ({ 'µA': 1e-6, uA: 1e-6, mA: 1e-3, A: 1, ms: 1e-3, s: 1, kV: 1e3, mV: 1e-3, V: 1 })[m[2]];
}
const near = (a, b, rel = 0.06, abs = 0) => Math.abs(a - b) <= Math.max(Math.abs(b) * rel, abs);

const setRange = (id, val) => `(() => { const e = document.getElementById('${id}'); e.value = '${val}'; e.dispatchEvent(new Event('input', {bubbles:true})); })()`;

const cards = {
  'resistor.html': [
    { name: '12 V, 1 kΩ → 12 mA', js: [setRange('v', 12), 'setOhms(1000)'], amps: 0.012 },
    { name: '9 V, 470 Ω → 19 mA', js: [setRange('v', 9), 'setOhms(470)'], amps: 0.01915 },
    { name: '5 V, 10 Ω → 500 mA', js: [setRange('v', 5), 'setOhms(10)'], amps: 0.5 },
  ],
  'diode.html': [
    { name: '0,30 V → 1,9 µA', js: [setRange('v', 0.3)], amps: 1.89e-6 },
    { name: '0,60 V → 1,2 mA', js: [setRange('v', 0.6)], amps: 1.19e-3 },
    { name: '0,70 V → 10 mA', js: [setRange('v', 0.7)], amps: 0.0102 },
    { name: '0,80 V → 88 mA', js: [setRange('v', 0.8)], amps: 0.0878 },
    { name: 'girato 0,80 V → ~0', js: [setRange('v', 0.8), "document.getElementById('flip').click()"], amps: 0, abs: 1e-7, attrs: { flipped: '1' } },
  ],
  'led.html': [
    { name: '12 V, 500 Ω → 20 mA', js: [setRange('v', 12), setRange('r', 500)], amps: 0.02, attrs: { burnt: '0' } },
    { name: '5 V, 150 Ω → 20 mA', js: [setRange('v', 5), setRange('r', 150)], amps: 0.02, attrs: { burnt: '0' } },
    { name: '9 V, 470 Ω → 15 mA', js: [setRange('v', 9), setRange('r', 470)], amps: 0.01489, attrs: { burnt: '0' } },
    { name: '1,5 V → 0 (sotto soglia)', js: [setRange('v', 1.5), setRange('r', 100)], amps: 0, abs: 1e-9, attrs: { burnt: '0' } },
    { name: '12 V, 300 Ω → 33 mA bruciato', js: [setRange('v', 12), setRange('r', 300)], amps: 0.0333, attrs: { burnt: '1' } },
  ],
  'transistor.html': [
    { name: '0,50 V → spento, Ic 0,4 mA', js: [setRange('vbe', 0.5)], amps: 4.08e-4, attrs: { state: 'off' } },
    { name: '0,70 V → si apre, Ib 0,30 mA, Ic 30 mA', js: [setRange('vbe', 0.7)], amps: 0.0300, attrs: { state: 'active' }, num: { ib: 3.0e-4 } },
    { name: '0,75 V → Ic 88 mA', js: [setRange('vbe', 0.75)], amps: 0.0879, attrs: { state: 'active' } },
    { name: '0,80 V → saturo, Ic 98 mA, Vce 0,2 V', js: [setRange('vbe', 0.8)], amps: 0.09833, attrs: { state: 'saturated' }, num: { vce: 0.2 } },
  ],
  'capacitor.html': [
    { name: '10 kΩ × 100 µF = 1 s', js: ['setOhms(10000)', 'setFarads(100e-6)'], seconds: 1 },
    { name: '1 kΩ × 1000 µF = 1 s', js: ['setOhms(1000)', 'setFarads(1000e-6)'], seconds: 1 },
    { name: '100 kΩ × 1000 µF = 100 s', js: ['setOhms(100000)', 'setFarads(1000e-6)'], seconds: 100 },
    { name: '1 kΩ × 1 µF = 1 ms', js: ['setOhms(1000)', 'setFarads(1e-6)'], seconds: 0.001 },
    { name: 'carica a 1 R·C = 63 %', fn: 'modelV(1, 10000, 100e-6, true)', value: 9 * (1 - Math.exp(-1)) },
    { name: 'alternata: sale con la frequenza', fn: 'modelAC(1000, 10e-6) > modelAC(50, 10e-6) && modelAC(50,10e-6) > modelAC(10,10e-6)', value: true },
  ],
  'inductor.html': [
    { name: 'a regime 120 mA', fn: 'model(10, 0.1)', value: 0.12 },
    { name: '100 mH dopo 1 ms → 76 mA', fn: 'model(0.001, 0.1)', value: 0.12 * (1 - Math.exp(-1)) },
    { name: 'apertura senza diodo → 1200 V', fn: 'spike(0.12, false)', value: 1200 },
    { name: 'apertura con diodo → 0,7 V', fn: 'spike(0.12, true)', value: 0.7 },
    { name: 'pagina: chiudi, aspetta, apri senza diodo → spike 1200 V mostrato', flow: 'nodiode', volts: 1200 },
    { name: 'pagina: col diodo → spike 0,7 V mostrato', flow: 'diode', volts: 0.7 },
  ],
  'transistor-faults.html': [
    // valori calcolati a mano (vedi resoconto): tolleranza assoluta in volt
    { name: 'sano: base-emettitore ≈ 0,73 V', fn: "measure(3, 6, 'ok', true)", value: 0.73, tol: 0.05 },
    { name: 'sano: collettore-emettitore ≈ 0,1 V', fn: "measure(4, 6, 'ok', true)", value: 0.12, tol: 0.08 },
    { name: 'sano: LED ≈ 2,0 V', fn: "measure(5, 4, 'ok', true)", value: 2.0, tol: 0.06 },
    { name: 'sano: R del LED ≈ 2,9 V (19 mA)', fn: "measure(1, 5, 'ok', true)", value: 2.89, tol: 0.06 },
    { name: 'sano: R di base ≈ 4,27 V', fn: "measure(2, 3, 'ok', true)", value: 4.27, tol: 0.05 },
    { name: 'sano, comando aperto: C-E ≈ 3,6 V', fn: "measure(4, 6, 'ok', false)", value: 3.57, tol: 0.1 },
    { name: 'RB aperta: base-emettitore 0', fn: "measure(3, 6, 'rb-open', true)", value: 0, tol: 0.01 },
    { name: 'RB aperta: tutta la tensione su RB ≈ 4,4', fn: "measure(2, 3, 'rb-open', true)", value: 4.43, tol: 0.08 },
    { name: 'RB aperta: C-E ≈ 3,6 V (LED con 1,4 V)', fn: "measure(4, 6, 'rb-open', true)", value: 3.57, tol: 0.1 },
    { name: 'LED aperto: tutta la tensione sul LED', fn: "measure(5, 4, 'led-open', true)", value: 4.9, tol: 0.12 },
    { name: 'LED aperto: R del LED 0', fn: "measure(1, 5, 'led-open', true)", value: 0, tol: 0.01 },
    { name: 'C-E in corto, comando aperto: LED acceso', fn: "measure(1, 5, 'ce-short', false)", value: 3.0, tol: 0.06 },
    { name: 'LED in corto: R del LED ≈ 4,9 V (33 mA)', fn: "measure(1, 5, 'led-short', true)", value: 4.9, tol: 0.08 },
    { name: 'comando morto: base-emettitore 0', fn: "measure(3, 6, 'switch-dead', true)", value: 0, tol: 0.01 },
    { name: 'B-E aperta: base-emettitore alta', fn: "measure(3, 6, 'be-open', true) > 1", value: true },
    { name: 'C-E aperto: LED spento, C-E alta', fn: "measure(4, 6, 'ce-open', true) > 3", value: true },
    { name: 'pagina: RB aperta, puntali 2→3 mostra 4,43 V', fn: "(setSwitch(true), setFault('rb-open'), setProbes(2, 3), /4,43\\s*V/.test(document.getElementById('big').textContent) && Math.abs(+document.getElementById('big').dataset.volts - 4.43) < 0.01)", value: true },
    { name: 'pagina: tabella misure chiave, LED aperto', fn: "(setFault('led-open'), Math.abs(+document.querySelector('[data-key=vled]').dataset.volts - 4.98) < 0.05)", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
  ],
  'resistor-faults.html': [
    // partitore 9 V, 2 kΩ sopra e 1 kΩ sotto: conti a mano col rapporto
    { name: 'sano: R1 6 V', fn: "measure(1, 2, 'ok')", value: 6.0, tol: 0.01 },
    { name: 'sano: mezzo 3 V', fn: "measure(2, 3, 'ok')", value: 3.0, tol: 0.01 },
    { name: 'R1 aperta: tutti i 9 V su R1', fn: "measure(1, 2, 'r1-open')", value: 9.0, tol: 0.01 },
    { name: 'R1 aperta: R2 zero', fn: "measure(2, 3, 'r1-open')", value: 0, tol: 0.01 },
    { name: 'R2 in corto: R1 prende 9 V', fn: "measure(1, 2, 'r2-short')", value: 9.0, tol: 0.01 },
    { name: 'R2 sbagliata 10 kΩ: mezzo 7,5 V', fn: "measure(2, 3, 'r2-wrong')", value: 7.5, tol: 0.01 },
    { name: 'R1 sbagliata 20 kΩ: mezzo 0,43 V', fn: "measure(2, 3, 'r1-wrong')", value: 9 / 21, tol: 0.01 },
    { name: 'pagina: tabella R2 sbagliata', fn: "(setFault('r2-wrong'), Math.abs(+document.querySelector('[data-key=vr2]').dataset.volts - 7.5) < 0.01)", value: true },
  ],
  'led-faults.html': [
    // 9 V, 470 Ω, LED rosso: (9 − 1,98) ÷ 470 = 14,9 mA
    { name: 'sano: LED ≈ 1,98 V', fn: "measure(3, 4, 'ok', true)", value: 1.985, tol: 0.03 },
    { name: 'sano: R ≈ 7,0 V (14,9 mA)', fn: "measure(2, 3, 'ok', true)", value: 7.015, tol: 0.03 },
    { name: 'LED girato: tutti i 9 V sul LED', fn: "measure(3, 4, 'led-reversed', true)", value: 9.0, tol: 0.02 },
    { name: 'LED interrotto: R zero', fn: "measure(2, 3, 'led-open', true)", value: 0, tol: 0.01 },
    { name: 'R aperta: letta ≈ 7,5 (LED con 1,5 V)', fn: "measure(2, 3, 'r-open', true)", value: 7.52, tol: 0.08 },
    { name: 'R da 47 Ω: R ≈ 6,9 V (≈ 147 mA)', fn: "measure(2, 3, 'r-too-small', true)", value: 6.9, tol: 0.05 },
  ],
  'diode-faults.html': [
    // 9 V, 1 kΩ, diodo al silicio: 0,69 V e 8,3 mA
    { name: 'sano: diodo ≈ 0,69 V', fn: "measure(3, 4, 'ok', true)", value: 0.69, tol: 0.02 },
    { name: 'sano: R ≈ 8,31 V', fn: "measure(2, 3, 'ok', true)", value: 8.31, tol: 0.02 },
    { name: 'diodo aperto: tutto sul diodo', fn: "measure(3, 4, 'd-open', true)", value: 9.0, tol: 0.02 },
    { name: 'diodo in corto: 9 V sulla R', fn: "measure(2, 3, 'd-short', true)", value: 9.0, tol: 0.02 },
    { name: 'prova diodi sano: 0,59 V diritto', fn: "diodeTest('ok', true)", value: 0.592, tol: 0.03 },
    { name: 'prova diodi sano: OL al contrario', fn: "diodeTest('ok', false) === Infinity", value: true },
    { name: 'prova diodi girato: 0,59 V al contrario', fn: "diodeTest('d-reversed', false)", value: 0.592, tol: 0.03 },
  ],
  'capacitor-faults.html': [
    // 9 V, 10 kΩ, 100 µF: R·C = 1 s
    { name: 'sano: dopo 1 s ≈ 5,7 V (63 %)', fn: "measure(3, 4, 'ok', true, 1)", value: 9 * (1 - Math.exp(-1)), tol: 0.05 },
    { name: 'sano: a regime ≈ 9 V', fn: "measure(3, 4, 'ok', true, 10)", value: 9.0, tol: 0.02 },
    { name: 'aperto: 9 V subito (50 ms)', fn: "measure(3, 4, 'c-open', true, 0.05)", value: 9.0, tol: 0.02 },
    { name: 'in corto (10 Ω): quasi zero', fn: "measure(3, 4, 'c-short', true, 10)", value: 0.009, tol: 0.005 },
    { name: 'perde (10 kΩ): si ferma a 4,5 V', fn: "measure(3, 4, 'c-leak', true, 10)", value: 4.5, tol: 0.02 },
    { name: 'perde: dopo 1 s 3,9 V', fn: "measure(3, 4, 'c-leak', true, 1)", value: 4.5 * (1 - Math.exp(-2)), tol: 0.05 },
  ],
  'inductor-faults.html': [
    // 12 V, bobina 100 Ω + 100 mH, diodo di ricircolo; 0,5 Ω di fili
    { name: 'sano: bobina ≈ 11,94 V (119 mA)', fn: "measure(1, 2, 'ok', true)", value: 12 * 100 / 100.5, tol: 0.03 },
    { name: 'sano, comando aperto: punto 2 a 12 V', fn: "measure(2, 3, 'ok', false)", value: 12.0, tol: 0.02 },
    { name: 'bobina aperta, comando aperto: 2 a 0', fn: "measure(2, 3, 'coil-open', false)", value: 0, tol: 0.1 },
    { name: 'picco col diodo ≈ 12,8 V', fn: "peakOnOpen('ok')", value: 12.8, tol: 0.2 },
    { name: 'picco senza diodo ≈ 1200 V', fn: "peakOnOpen('diode-missing')", value: 1194, tol: 15 },
    { name: 'diodo girato: positivo ≈ 1 V', fn: "measure(1, 3, 'diode-reversed', true)", value: 1.06, tol: 0.1 },
  ],
};

(async () => {
  const b = await chromium.launch();
  let fail = 0, total = 0;
  for (const [file, cases] of Object.entries(cards)) {
    if (only && only !== file) continue;
    for (const c of cases) {
      total++;
      const p = await b.newPage({ viewport: { width: 380, height: 800 } });
      const errs = [];
      p.on('pageerror', e => errs.push(e.message));
      await p.goto('file://' + path.join(dir, file));
      let ok = true, msg = '';
      try {
        if (c.fn) {
          const v = await p.evaluate(c.fn);
          ok = typeof c.value === 'boolean' ? v === c.value : (c.tol !== undefined ? Math.abs(v - c.value) <= c.tol : near(v, c.value, 0.02));
          msg = `funzione=${v}`;
        } else if (c.flow) {
          if (c.flow === 'diode') await p.evaluate(`(() => { const d = document.getElementById('diode'); if (!d.checked) d.click(); })()`);
          await p.evaluate(`document.getElementById('sw').click()`); // chiudi
          await p.waitForTimeout(4500);                              // a regime (5 tau al rallentatore)
          await p.evaluate(`document.getElementById('sw').click()`); // apri
          await p.waitForTimeout(400);
          const sp = await p.$eval('#spike', e => [e.dataset.volts, e.textContent]);
          const shown = parseShown(sp[1]);
          ok = near(+sp[0], c.volts, 0.03) && near(shown, c.volts, 0.06);
          msg = `data-volts=${sp[0]} mostrato="${sp[1].trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
        } else {
          for (const js of c.js) await p.evaluate(js);
          await p.waitForTimeout(100);
          const d = await p.$eval('#big', e => ({ ...e.dataset, text: e.textContent }));
          const shown = parseShown(d.text);
          if (c.seconds !== undefined) {
            ok = near(+d.seconds, c.seconds, 0.02) && near(shown, c.seconds, 0.06);
            msg = `data-seconds=${d.seconds} mostrato=${shown}`;
          } else {
            const abs = c.abs ?? 0;
            ok = near(Math.abs(+d.amps), c.amps, 0.02, abs) && near(shown, c.amps, 0.06, abs ? 1e-6 : 0);
            msg = `data-amps=${(+d.amps).toPrecision(4)} mostrato=${shown.toPrecision ? shown.toPrecision(3) : shown}`;
          }
          for (const [k, v] of Object.entries(c.attrs || {})) { if (d[k] !== v) { ok = false; msg += ` ${k}=${d[k]}≠${v}`; } else msg += ` ${k}=${v}`; }
          for (const [k, v] of Object.entries(c.num || {})) { if (!near(+d[k], v, 0.05)) { ok = false; msg += ` ${k}=${d[k]}≠${v}`; } else msg += ` ${k}=${(+d[k]).toPrecision(3)}`; }
        }
      } catch (e) { ok = false; msg = 'eccezione: ' + e.message.split('\n')[0]; }
      if (errs.length) { ok = false; msg += ' errori JS: ' + errs.join(' | '); }
      if (!ok) fail++;
      console.log(`${ok ? 'OK  ' : 'FAIL'} ${file.padEnd(16)} ${c.name.padEnd(42)} ${msg}`);
      await p.close();
    }
  }
  await b.close();
  console.log(`\n${total - fail}/${total} casi giusti`);
  process.exit(fail ? 1 : 0);
})();
