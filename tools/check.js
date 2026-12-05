// Controllo dei numeri mostrati nelle schede, nei casi noti.
// Uso: node check.js [scheda.html] [--dir cartella]
//   un caso con reducedMotion: 'reduce' apre la pagina con «Riduci movimento».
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

// ---- casi della revisione del 2026-12-03: conti indipendenti ----
// Ponte e 7805 (punti 1, 7, 8, 10, 11, 12, 14, 15 della revisione del 2026-12-03).

// 7805 della scheda: 150/130 °C, 65 °C/W, costante di tempo 20 s; 12 V, 500 mA → 3,5 W, tj libera 252,5 °C
const CARD = (() => {
  const tj = 25 + 3.5 * 65, tOn = 20 * Math.log((tj - 130) / (tj - 150)), tOff = 20 * Math.log((150 - 25) / (130 - 25));
  return { tOn, tOff, tmean: 25 + 65 * 3.5 * tOn / (tOn + tOff) };
})();
// 7805 del laboratorio, uscita in corto (0,05 Ω): acceso 1,6 A, ingresso 12 − 2 × 1,605 = 8,79 V, uscita 0,08 V;
// spento: solo i 5 mA di riposo, ingresso 12 − 2 × 0,005 = 11,99 V
const SHORT = (() => {
  const v1on = 12 - 2 * 1.605, v3on = 1.6 * 0.05, v1off = 12 - 2 * 0.005;
  const pOn = (v1on - v3on) * 1.6 + v1on * 0.005, pOff = v1off * 0.005;
  const tjOn = 25 + 65 * pOn, tjOff = 25 + 65 * pOff;
  const tOn = 20 * Math.log((tjOn - 130) / (tjOn - 150)), tOff = 20 * Math.log((150 - tjOff) / (130 - tjOff));
  const duty = tOn / (tOn + tOff);
  return { v1on, v1off, v3on, duty, period: tOn + tOff, temp: 25 + 65 * (duty * pOn + (1 - duty) * pOff), vin: v1off - duty * (v1off - v1on) };
})();
// Ponte, D3 in corto, fusibile saltato, voltmetro fra 1 e 2: il punto 2 è tenuto da D1/D4 a ±Vd, con Vd la caduta
// di un diodo di Shockley (IS 1e-8 A, N 1,8) a 17 V ÷ 10 MΩ = 1,7 µA: 1,8 × 25,85 mV × ln(171) ≈ 0,24 V.
// Efficace della parte alternata di e − Vd·segno(e): √(144 − 2 × 0,24 × 10,80 + 0,24²) ≈ 11,78 V (senza voltmetro 11,97).
const D_OLD = Math.sqrt(144 - 2 * 0.478 * (12 * Math.SQRT2 * 2 / Math.PI) + 0.478 ** 2);
const D3_12 = Math.sqrt(144 - 2 * 0.239 * (12 * Math.SQRT2 * 2 / Math.PI) + 0.239 ** 2);
// Alimentatore completo. Valori attesi: a mano (I/C, caduta × corrente) e con un conto indipendente in Python
// (integrazione esplicita a passo 2 µs, ponte risolto per bisezione, 7805 ideale,
// senza condensatore d'uscita): ok valle 13,36, Vpp 1,60, rampa 0,208 V/ms; c-low valle 4,77, Vpp 10,5,
// rampa 2,08; esr valle 10,84, Vpp 4,11, rampa 0,208, uscita 5,00; c-worn valle 4,92, Vpp 10,3, rampa 2,07.
// Il conto indipendente non ha il condensatore d'uscita: con la capacità ridotta la valle vera è un po' più alta.
// Guasti dell'elettrolitico: 'c-low' (100 µF, ESR 0,1 Ω), 'esr' (1000 µF, ESR 5 Ω), 'c-worn' (100 µF, ESR 5 Ω).
// Sezione 1 (punti 1, 9, 12, 19, 21).
// Valori calcolati a mano (conti scritti nei commenti).

// Riquadro «Con un oscilloscopio vero» (punti 1 e 23): uguale nelle cinque pagine e con le istruzioni giuste.
// Controlla il contenuto, non il numero delle voci: coccodrillo a terra, solo sulla massa, massa a terra solo se
// separata dalla rete, A−B con ogni canale riferito a terra e la tensione di ogni puntale verso terra, sonda differenziale.
const SCOPE_BOX = { name: 'oscilloscopio: riquadro vero, A−B riferito a terra', fn: `(a => !!a && a.closest('section.scope') !== null && (t => /collegato alla terra della presa/.test(t) && /Va solo su un punto di massa/.test(t) && /separato dalla rete/.test(t) && /A−B/.test(t) && /ogni canale resta riferito a terra/.test(t) && /reggere la sua tensione verso terra/.test(t) && /due puntali a 300 V/.test(t) && /sonda differenziale/.test(t) && !/due punti qualsiasi/.test(t))(a.textContent.replace(/\\s+/g, ' ')))(document.querySelector('.scope-real'))`, value: true };

const setV = v => `(e => { e.value = '${v}'; e.dispatchEvent(new Event('input', {bubbles: true})); })(document.getElementById('v'))`;

const cards = {
  // ---- Sezione 3, Comandare ----
  // MOSFET della scheda: 12 V, lampada 12 Ω, soglia 2 V, K = 2 A/V². Conti a mano:
  // 2,7 V → a metà: Id = 1 × 0,7² = 0,49 A, Vds = 12 − 12 × 0,49 = 6,12 V, P = 3,0 W.
  // 3,0 V → acceso: Vds = 12 − 12·2·(1·Vds − Vds²/2), cioè 12·Vds² − 25·Vds + 12 = 0, radice piccola
  //   Vds = (25 − √(625 − 576)) / 24 = 0,75 V, Id = (12 − 0,75) / 12 = 0,9375 A.
  // 5 V → Vds = (73 − √(5329 − 576)) / 24 = 0,169 V, Id = 0,986 A, P = 0,167 W.
  // 10 V → Vds = (193 − √(37249 − 576)) / 24 = 0,0624 V, Id = 0,9948 A.
  'mosfet.html': [
    { name: '0 V → spento, niente corrente', js: [setRange('vgs', 0)], amps: 0, attrs: { state: 'off' } },
    { name: '2,7 V → a metà, 0,49 A, Vds 6,12 V, 3 W', js: [setRange('vgs', 2.7)], amps: 0.49, attrs: { state: 'half' }, num: { vds: 6.12, p: 3.0 } },
    { name: '3,0 V → acceso, 0,94 A, Vds 0,75 V', js: [setRange('vgs', 3)], amps: 0.9375, attrs: { state: 'on' }, num: { vds: 0.75 } },
    { name: '5 V → 0,99 A, Vds 0,169 V, 0,167 W', js: [setRange('vgs', 5)], amps: 0.9859, attrs: { state: 'on' }, num: { vds: 0.169, p: 0.167 } },
    { name: '10 V → 0,995 A, Vds 0,062 V', js: [setRange('vgs', 10)], amps: 0.9948, attrs: { state: 'on' }, num: { vds: 0.0624 } },
    { name: 'pagina: a 2,7 V il calore dice «scotta»', fn: `(${setRange('vgs', 2.7)}, document.getElementById('heat').dataset.level === 'burn' && /Scotta/.test(document.getElementById('heat-message').textContent) && /3 W/.test(document.getElementById('heat-watts').textContent))`, value: true },
    // Punto 13: valori esatti. 2,7 V: ov 0,7, I = 0,49 A, Vds = 12 − 12 × 0,49 = 6,12 V, P = 2,9988 W.
    // 5 V: ov 3, Vds = (73 − √(73² − 4 × 12 × 12)) / 24 = 0,169083 V, I = 0,985910 A, P = 0,166701 W.
    { name: 'esatti: 2,7 V → Vds 6,12 V e 2,9988 W; 5 V → Vds 0,169083 V e 0,166701 W', fn: "(a => (b => Math.abs(a.vds - 6.12) < 1e-9 && Math.abs(a.p - 2.9988) < 1e-9 && Math.abs(b.vds - 0.169083) < 1e-6 && Math.abs(b.p - 0.166701) < 1e-6)(model(5)))(model(2.7))", value: true },
    // Punto 11: con «Riduci movimento» le frecce del gate spariscono dopo mezzo secondo.
    { name: 'movimento ridotto: le frecce del gate spariscono dopo 0,5 s', reducedMotion: 'reduce', fn: `new Promise(done => { ${setRange('vgs', 5)}; const g = document.getElementById('gate-arrows'); const during = g.style.opacity === '1'; setTimeout(() => done(during && g.style.opacity === '0'), 700); })`, value: true },
    { name: 'pagina: nessuna rottura data per certa a 150 °C', fn: `(${setRange('vgs', 2.7)}, !/150 °C/.test(document.getElementById('heat-message').textContent))`, value: true },
    { name: 'pagina: nel gate 0 µA', fn: `(${setRange('vgs', 5)}, document.getElementById('gate-current').textContent.trim() === '0 µA')`, value: true },
  ],
  // Laboratorio del MOSFET: comando 5 V con 25 Ω, R di gate 100 Ω, 10 kΩ verso massa, lampada 24 Ω a 12 V.
  // Sano, comando chiuso: I = 5 / 10125 = 0,494 mA → gate 4,938 V, comando 4,988 V; ov = 2,938:
  //   Vds = (142,02 − √(142,02² − 1152)) / 48 = 0,0857 V; lampada 11,91 V.
  // Gate bucato: 5 / 125 = 40 mA, comando 5 − 1 = 4,0 V, sulla R di gate 4,0 V.
  // R di gate aperta: il voltmetro (10 MΩ) e la 10 kΩ fanno un partitore: 5 × 1e7 / (1e7 + 1e4 + 25) ≈ 4,995 V.
  'mosfet-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (gs => gs.length > 0 && gs.every(g => g.style.opacity === '0') && (document.getElementById('verify').click(), gs.some(g => g.style.opacity === '1')))([...document.querySelectorAll('#circuit [id$=\"-arrows\"]')]))", value: true },
    { name: 'sano: gate–source ≈ 4,94 V', fn: "measure(3, 5, 'ok', true)", value: 4.938, tol: 0.01 },
    { name: 'sano: drain–source ≈ 0,086 V', fn: "measure(4, 5, 'ok', true)", value: 0.0857, tol: 0.003 },
    { name: 'sano: lampada ≈ 11,91 V', fn: "measure(1, 4, 'ok', true)", value: 11.914, tol: 0.01 },
    { name: 'sano, comando aperto: drain–source 12 V', fn: "measure(4, 5, 'ok', false)", value: 12.0, tol: 0.01 },
    { name: 'R di gate aperta: sulla R ≈ 4,995 V, gate 0', fn: "Math.abs(measure(2, 3, 'rg-open', true) - 4.995) < 0.002 && Math.abs(measure(3, 5, 'rg-open', true)) < 0.01", value: true },
    { name: 'gate bucato: comando cala a 4,0 V', fn: "measure(2, 5, 'gs-short', true)", value: 4.0, tol: 0.01 },
    { name: 'R di gate aperta: comando resta 5 V', fn: "measure(2, 5, 'rg-open', true)", value: 5.0, tol: 0.01 },
    // 12 × 0,01 / 24,01 = 4,998 mV (revisione della sezione 3, punto 13: tolleranza stretta).
    { name: 'D–S in corto, comando aperto: drain–source ≈ 5 mV', fn: "measure(4, 5, 'ds-short', false)", value: 0.0049979, tol: 0.00005 },
    { name: 'D–S aperto: tutta la tensione sul MOSFET', fn: "measure(4, 5, 'ds-open', true)", value: 12.0, tol: 0.01 },
    { name: 'lampada aperta: 12 V sulla lampada, 0 sul MOSFET', fn: "Math.abs(measure(1, 4, 'lamp-open', true) - 12) < 0.01 && Math.abs(measure(4, 5, 'lamp-open', true)) < 0.01", value: true },
    { name: 'comando morto: comando 0, drain 12 V', fn: "Math.abs(measure(2, 5, 'switch-dead', true)) < 0.01 && Math.abs(measure(4, 5, 'switch-dead', true) - 12) < 0.01", value: true },
    // Gate appeso: chiuso e riaperto, la lampada resta accesa; il voltmetro sul gate lo scarica (10 MΩ contro 100 GΩ).
    { name: 'gate appeso: comando aperto, drain–source ≈ 0,084 V', fn: "measure(4, 5, 'pd-missing', false)", value: 0.084, tol: 0.005 },
    { name: 'pagina: gate appeso, chiudi e riapri: lampada accesa', fn: "(setProbes(4, 5), setFault('pd-missing'), setSwitch(true), setSwitch(false), gateMemory() > 4.9 && +document.getElementById('lamp-fill').getAttribute('opacity') > 0.95 && Math.abs(+document.getElementById('big').dataset.volts - 0.084) < 0.005)", value: true },
    { name: 'pagina: il puntale sul gate lo scarica, la lampada si spegne', fn: "(setProbes(4, 5), setFault('pd-missing'), setSwitch(true), setSwitch(false), setProbes(3, 5), gateMemory() < 0.01 && +document.getElementById('lamp-fill').getAttribute('opacity') < 0.01 && (setProbes(4, 5), Math.abs(+document.getElementById('big').dataset.volts - 12) < 0.01))", value: true },
    { name: 'pagina: sano, chiudi e riapri: lampada spenta', fn: "(setProbes(4, 5), setFault('ok'), setSwitch(true), setSwitch(false), gateMemory() < 0.01 && +document.getElementById('lamp-fill').getAttribute('opacity') < 0.01)", value: true },
    { name: 'risolutore: converge in ogni caso (gate da 0 a 12 V)', fn: "(() => { for (const on of [true, false]) for (const f of ['ok','switch-dead','rg-open','pd-missing','gs-short','ds-short','ds-open','lamp-open']) for (const vg of [0, 2.5, 5, 12]) for (let r = 1; r <= 5; r++) for (let b = 1; b <= 5; b++) solve(f, on, r, b, vg); return true; })()", value: true },
    { name: 'pagina: tabella, gate appeso a comando aperto, D–S evidenziato', fn: "(setProbes(4, 5), setFault('pd-missing'), setSwitch(true), setSwitch(false), document.querySelector('[data-key=vds]').classList.contains('evidence'))", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    // Revisione dei guasti (2026-12-05): lampada interrotta e comando aperto. Due interruzioni in fila (lampada e MOSFET):
    // il tester da 10 MΩ fra 1 e 4 non chiude nessun giro e legge 0 V, non 12. La spiegazione a comando aperto lo dice.
    { name: 'lampada interrotta, comando aperto: 0 V sulla lampada e sul drain', fn: "Math.abs(measure(1, 4, 'lamp-open', false)) < 0.01 && Math.abs(measure(4, 5, 'lamp-open', false)) < 0.01 && Math.abs(measure(1, 4, 'lamp-open', true) - 12) < 0.01", value: true },
    { name: 'lampada interrotta, comando aperto: la spiegazione non dice «ha tutti i 12 V»', fn: "(setFault('lamp-open'), setSwitch(false), (t => /due interruzioni in fila/.test(t) && !/ha tutti i 12 V/.test(t))(document.getElementById('fault-explanation').textContent)) && (setSwitch(true), /ha tutti i 12 V/.test(document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'giro guidato, sano: gate 4,94 V, lampada 11,91 V e 496 mA, drain–source 0,09 V', fn: "(setFault('ok'), setSwitch(true), tour.open(false), tour.show(3), (r => (tour.close(), r))((s => s.length === 7 && s[2].volts === '4,94 V' && s[3].volts === '11,91 V' && s[3].amps === '496 mA' && s[4].volts === '0,09 V' && s[5].volts === '12,00 V' && /11,91\\s*V/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato: gate bucato, 4,00 V e 40 mA; senza resistenza verso massa, a comando aperto il tester scarica il gate', fn: "(setFault('gs-short'), tour.open(false), (a => (tour.close(), setFault('pd-missing'), setProbes(4, 5), setSwitch(false), (m => (tour.open(false), (b => (tour.close(), setFault('ok'), a && m > 4.9 && b))((s => s[0].text.includes('l’hanno scaricato') && s[2].volts === '0,00 V' && s[3].volts === '0,00 V' && gateMemory() < .01)(tour.state().steps))))(gateMemory())))((s => s[0].volts === '4,00 V' && s[0].amps === '40 mA' && s[1].amps === '40 mA')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 6 && tour.state().steps.every(s => !/è lei la diga|filamento|un filo solo|L’interruttore è|è rotto/.test(s.text))))", value: true },
  ],
  // PNP: lo stesso modello dell'NPN con la tensione presa fra emettitore e base (vedi 'transistor.html');
  // in più la base da massa: 12 − Veb (0,50 → 11,50 V; 0,70 → 11,30 V; 0,80 → 11,20 V).
  'pnp.html': [
    { name: '0,50 V → spento, Ic 0,4 mA', js: [setRange('veb', 0.5)], amps: 4.08e-4, attrs: { state: 'off' } },
    { name: '0,70 V → si apre, Ib 0,30 mA, Ic 30 mA', js: [setRange('veb', 0.7)], amps: 0.0300, attrs: { state: 'active' }, num: { ib: 3.0e-4 } },
    { name: '0,80 V → saturo, Ic 98 mA, Vce 0,2 V', js: [setRange('veb', 0.8)], amps: 0.09833, attrs: { state: 'saturated' }, num: { vce: 0.2 } },
    { name: 'base da massa: 0,70 V → 11,30 V', fn: `(${setRange('veb', 0.7)}, +document.getElementById('big').dataset.vb)`, value: 11.3, tol: 1e-9 },
    { name: 'pagina: 0,70 V → «11,30 V» sulla base, nel risultato e nello schema', fn: `(${setRange('veb', 0.7)}, document.getElementById('base-ground').textContent.trim() === '11,30 V' && document.getElementById('base-ground-label').textContent.trim() === '11,30 V')`, value: true },
    // Revisione della sezione 3, punto 3: è il comando a stare 7 V sotto, la base resta a circa 0,7 V.
    { name: 'pagina: la trappola dei 5 V distingue comando, base e resistenza', fn: "(t => /comando sta 12 V oppure 7 V sotto/.test(t) && /base resta circa 0,7 V sotto/.test(t) && !/tiene la base 7 V/.test(t))(document.querySelector('.trap').textContent.replace(/\\s+/g, ' '))", value: true },
  ],
  // Laboratorio del PNP: emettitore a 12 V, 10 kΩ fra emettitore e base, 1 kΩ dalla base al comando,
  // comando verso massa con 25 Ω, lampada 24 Ω. Ebers–Moll: IS 1e-14 A, guadagno 100.
  // Valori attesi da un conto indipendente in Python (Newton con jacobiano numerico, voltmetro da 10 MΩ fra i puntali):
  //   sano chiuso: Veb 0,8158, Vec 0,1157, lampada 11,884, R di base 10,911, comando 0,2728, base 11,184;
  //   sano aperto: Vec 12, comando 11,987 (visto attraverso 1 kΩ + 10 kΩ), base 11,988;
  //   comando a 5 V, aperto: comando 5,151, base 11,185, Vec 0,160; E–B aperta: Veb 10,883, base 1,116;
  //   E–B in corto: R di base 11,707, comando 0,293; R di base aperta: R di base 11,988, comando 0.
  'pnp-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (gs => gs.length > 0 && gs.every(g => g.style.opacity === '0') && (document.getElementById('verify').click(), gs.some(g => g.style.opacity === '1')))([...document.querySelectorAll('#circuit [id$=\"-arrows\"]')]))", value: true },
    { name: 'sano: emettitore–base ≈ 0,816 V', fn: "measure(1, 3, 'ok', true)", value: 0.8158, tol: 0.002 },
    { name: 'sano: emettitore–collettore ≈ 0,116 V', fn: "measure(1, 4, 'ok', true)", value: 0.1157, tol: 0.002 },
    { name: 'sano: lampada ≈ 11,88 V', fn: "measure(4, 5, 'ok', true)", value: 11.884, tol: 0.005 },
    { name: 'sano: comando ≈ 0,27 V', fn: "measure(2, 5, 'ok', true)", value: 0.2728, tol: 0.002 },
    { name: 'sano, comando aperto: E–C 12 V, base 11,99 V', fn: "Math.abs(measure(1, 4, 'ok', false) - 12) < 0.01 && Math.abs(measure(3, 5, 'ok', false) - 11.988) < 0.002", value: true },
    { name: 'comando a 5 V, chiuso: come sano', fn: "Math.abs(measure(1, 4, 'cmd-5v', true) - measure(1, 4, 'ok', true)) < 1e-9", value: true },
    { name: 'comando a 5 V, aperto: comando 5,15 V', fn: "measure(2, 5, 'cmd-5v', false)", value: 5.151, tol: 0.005 },
    { name: 'comando a 5 V, aperto: lampada accesa, E–C 0,16 V', fn: "measure(1, 4, 'cmd-5v', false)", value: 0.1604, tol: 0.003 },
    { name: 'comando a 5 V, aperto: base 11,18 V', fn: "measure(3, 5, 'cmd-5v', false)", value: 11.185, tol: 0.005 },
    { name: 'comando morto: E–B 0, comando quasi 12 V', fn: "Math.abs(measure(1, 3, 'switch-dead', true)) < 0.01 && Math.abs(measure(2, 5, 'switch-dead', true) - 11.987) < 0.003", value: true },
    { name: 'R di base aperta: 11,99 V su R, comando 0', fn: "Math.abs(measure(3, 2, 'rb-open', true) - 11.988) < 0.003 && Math.abs(measure(2, 5, 'rb-open', true)) < 0.005", value: true },
    { name: 'E–B in corto: 11,71 V su R, comando 0,29 V', fn: "Math.abs(measure(3, 2, 'eb-short', true) - 11.707) < 0.005 && Math.abs(measure(2, 5, 'eb-short', true) - 0.2927) < 0.003", value: true },
    { name: 'E–B aperta: emettitore–base ≈ 10,88 V', fn: "measure(1, 3, 'eb-open', true)", value: 10.883, tol: 0.005 },
    { name: 'E–C aperto: tutta la tensione sul PNP', fn: "measure(1, 4, 'ec-open', true)", value: 12.0, tol: 0.01 },
    { name: 'E–C in corto, comando aperto: lampada accesa', fn: "measure(4, 5, 'ec-short', false)", value: 11.995, tol: 0.005 },
    { name: 'lampada aperta: 12 V sulla lampada, E–C quasi 0', fn: "Math.abs(measure(4, 5, 'lamp-open', true) - 11.982) < 0.005 && Math.abs(measure(1, 4, 'lamp-open', true) - 0.0179) < 0.003", value: true },
    { name: 'risolutore: converge in ogni caso e con ogni coppia di puntali', fn: "(() => { for (const on of [true, false]) for (const f of ['ok','switch-dead','rb-open','cmd-5v','eb-open','eb-short','ec-short','ec-open','lamp-open']) { solve(f, on); for (let r = 1; r <= 5; r++) for (let b = 1; b <= 5; b++) solve(f, on, r, b); } return true; })()", value: true },
    { name: 'pagina: comando a 5 V, aperto, puntali 2→5 mostra 5,15 V e la lampada accesa', fn: "(setFault('cmd-5v'), setSwitch(false), setProbes(2, 5), /5,15\\s*V/.test(document.getElementById('big').textContent) && +document.getElementById('lamp-fill').getAttribute('opacity') > 0.95)", value: true },
    { name: 'pagina: tabella, comando a 5 V aperto, comando evidenziato', fn: "(setFault('cmd-5v'), setSwitch(false), document.querySelector('[data-key=vcmd]').classList.contains('evidence') && document.querySelector('[data-key=vec]').classList.contains('evidence'))", value: true },
    { name: 'pagina: sano, comando aperto, lampada spenta', fn: "(setFault('ok'), setSwitch(false), +document.getElementById('lamp-fill').getAttribute('opacity') < 0.01)", value: true },
    { name: 'quiz: i due gemelli danno «quasi giusto», gli altri no', fn: "/Quasi/.test(quizVerdict('eb-short', 'rb-open')) && /Quasi/.test(quizVerdict('rb-open', 'eb-short')) && quizVerdict('ec-short', 'rb-open') === 'Non è questo.' && quizVerdict('ok', 'ok') === 'Giusto!'", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    // Revisione dei guasti (2026-12-05): emettitore–collettore interrotto. Il collettore è staccato, ma la giunzione
    // emettitore–base resta intera e porta solo la corrente di base (10,9 mA invece dei 506 mA dell'emettitore sano):
    // ic = 0 → ecb = eeb ÷ 2, ib = 0,51 · IS · eeb → Veb = 25,85 mV × ln(10,92 mA ÷ 0,51e-14 A) = 0,734 V, meno che da sano (0,816).
    // È la stessa giunzione della lampada interrotta (collettore appeso). Prima il modello dava 0,836 V, più che da sano.
    { name: 'E–C interrotto: fra emettitore e base 0,734 V, meno che da sano', fn: "measure(1, 3, 'ec-open', true)", value: 0.734, tol: 0.004 },
    { name: 'E–C interrotto: stessa giunzione della lampada interrotta, e sotto il sano', fn: "Math.abs(measure(1, 3, 'ec-open', true) - measure(1, 3, 'lamp-open', true)) < 0.002 && measure(1, 3, 'ec-open', true) < measure(1, 3, 'ok', true) - 0.05", value: true },
    { name: 'E–C interrotto: la spiegazione dice 0,73 V', fn: "(setFault('ec-open'), /0,73 V sotto l.emettitore/.test(document.getElementById('fault-explanation').textContent) && /0,73 V/.test(document.querySelector('table tbody tr').textContent))", value: true },
    // Comando aperto: lampada interrotta = due interruzioni in fila, il tester legge 0 V sulla lampada (non «tutti i 12 V»);
    // resistenza di base interrotta = il punto 2 è isolato e il tester lo porta a zero, da sano legge 12 × 10 ÷ 10,011 = 11,99 V.
    { name: 'comando aperto, lampada interrotta: 0 V sulla lampada, e la spiegazione lo dice', fn: "Math.abs(measure(4, 5, 'lamp-open', false)) < 0.01 && (setFault('lamp-open'), setSwitch(false), (t => /due interruzioni in fila/.test(t) && !/ha tutti i 12 V/.test(t))(document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'comando aperto, R di base interrotta: punto 2 a zero invece di 11,99 V, e la spiegazione lo dice', fn: "Math.abs(measure(2, 5, 'rb-open', false)) < 0.01 && Math.abs(measure(2, 5, 'ok', false) - 11.987) < 0.01 && (setFault('rb-open'), setSwitch(false), /il punto 2 legge zero/.test(document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'giro guidato, sano: R di base 10,91 V e 10,9 mA, giunzione 0,82 V, PNP 0,12 V, lampada 11,88 V e 495 mA', fn: "(setFault('ok'), setSwitch(true), tour.open(false), tour.show(4), (r => (tour.close(), r))((s => s.length === 7 && s[1].volts === '10,91 V' && s[1].amps === '10,9 mA' && s[2].volts === '0,82 V' && s[3].volts === '0,12 V' && s[4].volts === '11,88 V' && s[4].amps === '495 mA' && s[5].volts === '12,00 V' && /11,88\\s*V/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato: R di base interrotta (punto 2 a zero tondo) contro E–B in corto (0,29 V); comando a 5 V, aperto, lampada accesa', fn: "(setFault('rb-open'), tour.open(false), (a => (setFault('eb-short'), (b => (setFault('cmd-5v'), setSwitch(false), (c => (tour.close(), setSwitch(true), setFault('ok'), a && b && c))((s => s[0].volts === '5,15 V' && s[3].volts === '0,16 V' && s[4].amps === '493 mA')(tour.state().steps))))((s => s[0].volts === '0,29 V' && s[1].volts === '11,71 V' && s[1].text.includes('Qui passano'))(tour.state().steps))))((s => s[0].volts === '0,00 V' && s[0].text.includes('zero tondo') && s[1].ohms === 'interrotta' && s[1].text.includes('è lei la diga'))(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 6 && tour.state().steps.every(s => !/è lei la diga|filamento|un filo solo|Il comando è|è rotto|giunzione è interrotta|Qui passano|va bene per un circuito/.test(s.text))))", value: true },
  ],
  // Relè: bobina 400 Ω; 12 V → 12 / 400 = 30 mA, 12 × 0,03 = 0,36 W; 6 V → 15 mA.
  // Aggancia a 8,5 V, si stacca sotto 4 V: a 6 V resta com'era (12 → 6 agganciato, 0 → 6 a riposo).
  'relay.html': [
    { name: '12 V → 30 mA, agganciato', js: [setRange('vcoil', 12)], amps: 0.03, attrs: { state: 'engaged' }, num: { watts: 0.36 } },
    { name: '12 V poi 6 V → 15 mA, resta agganciato', js: [setRange('vcoil', 12), setRange('vcoil', 6)], amps: 0.015, attrs: { state: 'engaged' } },
    { name: '0 V poi 6 V → resta a riposo', js: [setRange('vcoil', 0), setRange('vcoil', 6)], amps: 0.015, attrs: { state: 'released' } },
    { name: '12 V poi 3,9 V → si stacca', js: [setRange('vcoil', 12), setRange('vcoil', 3.9)], amps: 0.00975, attrs: { state: 'released' } },
    { name: 'da 0: 8,4 V a riposo, 8,5 V aggancia', fn: `(${setRange('vcoil', 8.4)}, document.getElementById('big').dataset.state === 'released') && (${setRange('vcoil', 8.5)}, document.getElementById('big').dataset.state === 'engaged')`, value: true },
    { name: 'pagina: agganciato accende NA e spegne NC', fn: `(${setRange('vcoil', 12)}, document.getElementById('na-fill').getAttribute('opacity') === '1' && document.getElementById('nc-fill').getAttribute('opacity') === '0')`, value: true },
    { name: 'grafico: il salto disegnato a 8,5 V, dove scatta il punto', fn: `(${setRange('vcoil', 8.5)}, (x => Math.abs(x - 213.13) < 0.5 && /H213 V50/.test(document.querySelector('.loop-line').getAttribute('d')))(+document.getElementById('loop-point').getAttribute('cx')))`, value: true },
    { name: 'pagina: a 6 V da 12 spiega la memoria', fn: `(${setRange('vcoil', 12)}, ${setRange('vcoil', 6)}, /perché lo era già/.test(document.getElementById('memory-message').textContent))`, value: true },
  ],
  // Fotoaccoppiatore: LED di Shockley (IS 2,5e-15 A, N 1,6) con 330 Ω; uscita con 1 kΩ verso 5 V,
  // fototransistor CTR × I_LED × (1 − e^(−V/0,15)). Conto indipendente in Python (bisezione):
  //   5 V → 11,497 mA, uscita 0,0837 V (invecchiato, CTR 0,3: 1,551 V); 2 V → 2,593 mA, uscita 2,407 V;
  //   1,2 V → 0,402 mA, uscita 4,598 V.
  'optocoupler.html': [
    { name: '5 V → LED 11,5 mA, uscita bassa', js: [setRange('vin', 5)], amps: 0.011497, attrs: { state: 'low' } },
    { name: '5 V → uscita 0,0837 V', fn: `(${setRange('vin', 5)}, +document.getElementById('big').dataset.vout)`, value: 0.0837, tol: 0.0002 },
    { name: '5 V, LED invecchiato → uscita 1,551 V, incerta', fn: `(${setRange('vin', 5)}, (a => (a.checked = true, a.dispatchEvent(new Event('change'))))(document.getElementById('aged')), document.getElementById('big').dataset.state === 'uncertain' && Math.abs(+document.getElementById('big').dataset.vout - 1.551) < 0.002)`, value: true },
    { name: '2 V → LED 2,59 mA, uscita 2,407 V, alta', fn: `(${setRange('vin', 2)}, (d => Math.abs(+d.amps - 0.0025927) < 2e-6 && Math.abs(+d.vout - 2.4073) < 0.002 && d.state === 'high')(document.getElementById('big').dataset))`, value: true },
    { name: '1,2 V → 0,40 mA, uscita 4,598 V', fn: `(${setRange('vin', 1.2)}, (d => Math.abs(+d.amps - 0.0004021) < 1e-6 && Math.abs(+d.vout - 4.5979) < 0.002)(document.getElementById('big').dataset))`, value: true },
    { name: '0 V → niente corrente, uscita 5 V', js: [setRange('vin', 0)], amps: 0, attrs: { state: 'high' } },
    { name: 'grafico: il punto sta sulla curva, scala 0–5 V', fn: `(${setRange('vin', 5)}, Math.abs(+document.getElementById('graph-point').getAttribute('cy') - (200 - 0.0837 / 5 * 180)) < 0.05)`, value: true },
    { name: 'schema: nessun filo passa sopra la resistenza da 1 kΩ (x 270, y 104–144)', fn: "[...document.querySelectorAll('.experiment .circuit path.wire')].every(p => { const d = p.getAttribute('d'); const segs = d.match(/M270 (\\d+) V(\\d+)/g) || []; return segs.every(m => { const [, a, b] = m.match(/M270 (\\d+) V(\\d+)/).map(Number); return Math.max(a, b) <= 104 || Math.min(a, b) >= 144; }); }) && !/V104[^M]*V144/.test(document.querySelector('.experiment .circuit').innerHTML)", value: true },
    { name: 'disegno del PC817: il pallino accanto al piedino 1', fn: "(dot => { const one = [...document.querySelectorAll('.symbol svg text')].find(t => t.textContent === '1' && +t.getAttribute('x') > 300); return Math.abs(+dot.getAttribute('cx') - +one.getAttribute('x')) < 10 && Math.abs(+dot.getAttribute('cy') - +one.getAttribute('y')) < 60; })(document.querySelector('.symbol svg circle[r=\"4\"]'))", value: true },
  ],
  // Laboratorio del fotoaccoppiatore: lato A comando 5 V con 25 Ω, 330 Ω (guasto 3,3 kΩ), LED come sopra;
  // lato B 5 V, 1 kΩ, fototransistor come sopra (invecchiato: CTR 0,3). Due masse separate. Python,
  // voltmetro da 10 MΩ fra i puntali:
  //   sano: comando 4,7326, R 3,5296, LED 1,2030, uscita 0,0921, 1 kΩ 4,9079;
  //   LED aperto: LED 4,9998, uscita 4,9995; R grande: R 3,8593, LED 1,1115, uscita 3,8301;
  //   invecchiato: uscita 1,7911; resistenza da 1 kΩ aperta: su di lei 5,0000, uscita 0.
  'optocoupler-faults.html': [
    { name: 'sano: LED 1,203 V, R 3,530 V', fn: "Math.abs(measure(2, 3, 'ok', true) - 1.2030) < 0.0005 && Math.abs(measure(1, 2, 'ok', true) - 3.5296) < 0.0005", value: true },
    { name: 'sano: uscita 0,0921 V', fn: "measure(5, 6, 'ok', true)", value: 0.0921, tol: 0.0003 },
    { name: 'sano, comando aperto: lato A a zero, uscita 4,9995 V', fn: "Math.abs(measure(1, 3, 'ok', false)) < 1e-6 && Math.abs(measure(5, 6, 'ok', false) - 4.9995) < 0.0003", value: true },
    { name: 'LED aperto: tutto il comando sul LED, uscita alta', fn: "Math.abs(measure(2, 3, 'led-open', true) - 4.9998) < 0.0005 && Math.abs(measure(5, 6, 'led-open', true) - 4.9995) < 0.0005", value: true },
    { name: 'R grande: LED 1,1115 V, uscita 3,830 V', fn: "Math.abs(measure(2, 3, 'r-big', true) - 1.1115) < 0.0005 && Math.abs(measure(5, 6, 'r-big', true) - 3.8301) < 0.001", value: true },
    { name: 'invecchiato: lato A come sano, uscita 1,791 V', fn: "Math.abs(measure(2, 3, 'led-weak', true) - measure(2, 3, 'ok', true)) < 1e-9 && Math.abs(measure(5, 6, 'led-weak', true) - 1.7911) < 0.001", value: true },
    { name: 'fototransistor in corto, comando aperto: uscita 0, 1 kΩ a 5 V', fn: "Math.abs(measure(5, 6, 'out-short', false)) < 0.001 && Math.abs(measure(4, 5, 'out-short', false) - 4.9999) < 0.0005", value: true },
    { name: 'fototransistor aperto: uscita 4,9995 V col LED acceso', fn: "measure(5, 6, 'out-open', true)", value: 4.9995, tol: 0.0003 },
    { name: '1 kΩ aperta: 5 V su di lei, uscita 0', fn: "Math.abs(measure(4, 5, 'pu-open', true) - 5) < 0.001 && Math.abs(measure(5, 6, 'pu-open', true)) < 0.001", value: true },
    { name: 'un puntale per parte: nessun numero', fn: "[[1,4],[2,6],[3,6],[5,1]].every(([r, b]) => Number.isNaN(measure(r, b, 'ok', true)))", value: true },
    { name: 'pagina: un puntale per parte, il display lo dice', fn: "(setFault('ok'), setProbes(2, 6), document.getElementById('big').dataset.volts === 'NaN' && /masse sono separate/.test(document.getElementById('probe-reading').textContent))", value: true },
    { name: 'pagina: tabella, invecchiato, uscita evidenziata e lato A no', fn: "(setFault('led-weak'), document.querySelector('[data-key=vout]').classList.contains('evidence') && !document.querySelector('[data-key=vled]').classList.contains('changed'))", value: true },
    { name: 'quiz: il LED nella scatola non si vede', fn: "(document.getElementById('quiz').click(), document.getElementById('led-glow').getAttribute('opacity') === '0' && document.getElementById('logic-label').textContent === '' && !document.getElementById('observed').hidden && /scatola/.test(document.getElementById('observed').textContent))", value: true },
    { name: 'risolutore: numeri finiti dalla stessa parte, nessun numero a cavallo', fn: "(() => { for (const on of [true, false]) for (const f of ['ok','led-open','r-big','led-weak','out-short','out-open','pu-open']) for (let r = 1; r <= 6; r++) for (let b = 1; b <= 6; b++) { const v = measure(r, b, f, on), same = (r <= 3) === (b <= 3); if (same ? !Number.isFinite(v) : !Number.isNaN(v)) return false; } return true; })()", value: true },
    { name: 'risolutore: lato B, la corrente torna (KCL al nodo d’uscita)', fn: "['ok','led-weak','r-big'].every(f => { const s = solve(f, true); const iPull = (5 - s.v.c) / 1000; return Math.abs(iPull - s.ic - s.v.c * 1e-12) < 1e-9; })", value: true },
    { name: 'quiz: le frecce delle correnti non si vedono', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), window.quizFault === 'ok' && [...document.querySelectorAll('#in-arrows, #out-arrows')].every(g => g.style.opacity === '0'))", value: true },
    { name: 'pull-up aperta: il suggerimento manda ad aprire il comando', fn: "(setFault('pu-open'), /Apri il comando/.test(document.getElementById('fault-explanation').textContent) && /4,91/.test(document.getElementById('fault-explanation').textContent) && Math.abs(measure(4, 5, 'pu-open', false)) < 0.001 && Math.abs(measure(4, 5, 'out-short', false) - 5) < 0.001)", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    { name: 'giro guidato, sano: LED 1,20 V e 10,7 mA, barriera senza lettura, 4,91 mA sulla resistenza, uscita 0,09 V', fn: "(setFault('ok'), setSwitch(true), tour.open(false), tour.show(3), (r => (tour.close(), r))(((s, r) => s.length === 7 && s[1].amps === '10,7 mA' && s[2].volts === '1,20 V' && s[3].volts === '– – –' && s[4].amps === '4,91 mA' && s[5].volts === '0,09 V' && /– – –/.test(r))(tour.state().steps, document.getElementById('big').textContent)))", value: true },
    { name: 'giro guidato: resistenza da 3,3 kΩ, 1,17 mA veri e uscita a 3,83 V; LED al 30 %, 3,21 mA; resistenza da 1 kΩ interrotta a comando aperto', fn: "(setFault('r-big'), tour.open(false), (a => (setFault('led-weak'), (b => (setFault('pu-open'), setSwitch(false), (c => (tour.close(), setSwitch(true), setFault('ok'), a && b && c))((s => s[4].volts === '0,00 V' && s[4].text.includes('insieme non fanno i 5 V') && s[5].volts === '0,00 V')(tour.state().steps))))((s => s[3].text.includes('3,21 mA') && s[5].volts === '1,79 V')(tour.state().steps))))((s => s[1].amps === '1,17 mA' && s[1].ohms === '3,3 kΩ' && s[5].volts === '3,83 V')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 6 && tour.state().steps.every(s => !/è lui la diga|3,3 kΩ|è interrotta\\.|è in corto|può portarne fino/.test(s.text))))", value: true },
  ],
  // Potenziometro da 10 kΩ fra 5 V e massa, carico fra cursore e massa, tester da 10 MΩ sempre in parallelo.
  // Conto indipendente in Python: senza carico 50 % → 2,4994 V; 1 kΩ: 25 % → 0,4348, 50 % → 0,7142;
  // 10 kΩ: 50 % → 1,9996, 75 % → 3,1574; 100 kΩ: 50 % → 2,4384.
  'potentiometer.html': [
    { name: '50 %, senza carico → 2,4994 V', fn: `(${setRange('pos', 50)}, +document.getElementById('big').dataset.volts)`, value: 2.4994, tol: 0.0003 },
    { name: '50 %, carico 10 kΩ → 1,9996 V', fn: `(${setRange('pos', 50)}, document.querySelector('[data-load="10000"]').click(), +document.getElementById('big').dataset.volts)`, value: 1.9996, tol: 0.0003 },
    { name: '25 %, carico 1 kΩ → 0,4348 V, 0,815 V sotto il valore senza carico', fn: `(${setRange('pos', 25)}, document.querySelector('[data-load="1000"]').click(), (d => Math.abs(+d.volts - 0.4348) < 0.0003 && Math.abs(+d.unloaded - 1.2498) < 0.0003 && Math.abs(+d.unloaded - +d.volts - 0.8150) < 0.0005 && /0,82 V/.test(document.getElementById('load-message').textContent))(document.getElementById('big').dataset))`, value: true },
    { name: '75 %, carico 10 kΩ → 3,1574 V', fn: `(${setRange('pos', 75)}, document.querySelector('[data-load="10000"]').click(), +document.getElementById('big').dataset.volts)`, value: 3.1574, tol: 0.0003 },
    { name: '50 %, carico 100 kΩ → 2,4384 V', fn: `(${setRange('pos', 50)}, document.querySelector('[data-load="100000"]').click(), +document.getElementById('big').dataset.volts)`, value: 2.4384, tol: 0.0003 },
    { name: 'fine corsa: 0 e 5 V anche col carico da 1 kΩ', fn: "Math.abs(model(0, 1000).vout) < 1e-4 && Math.abs(model(1, 1000).vout - 5) < 1e-4", value: true },
    { name: 'grafico: il punto sta sulla curva', fn: `(${setRange('pos', 50)}, document.querySelector('[data-load="1000"]').click(), Math.abs(+document.getElementById('graph-point').getAttribute('cy') - (200 - 0.7142 / 5 * 180)) < 0.05)`, value: true },
  ],
  // Laboratorio del potenziometro: 5 V fra 1 e 3, pista 10 kΩ (trimmer sbagliato 100 kΩ), cursore 0,01 Ω, carico 10 kΩ.
  // Pista interrotta al 70 % o al 30 %. Python (analisi nodale a mano, tester da 10 MΩ):
  //   50 %: sano 1,9996; taglio verso 1 → 0; taglio verso 3 → 3,3322; cursore staccato → 0 (1 → 2: 4,9950);
  //   trimmer 100 kΩ → 0,7138; 80 %: sano 3,4478, taglio verso 1 → 4,1660; 20 %: taglio verso 3 → 0.
  'potentiometer-faults.html': [
    { name: 'sano, 50 %: uscita 1,9996 V', fn: "measure(2, 3, 'ok', 0.5)", value: 1.9996, tol: 0.0003 },
    { name: 'sano, 80 %: uscita 3,4478 V, sopra 1,5515 V', fn: "Math.abs(measure(2, 3, 'ok', 0.8) - 3.4478) < 0.0003 && Math.abs(measure(1, 2, 'ok', 0.8) - 1.5515) < 0.0003", value: true },
    { name: 'taglio verso 1: zero al 50 %, 4,166 V all’80 %', fn: "Math.abs(measure(2, 3, 'track-open-top', 0.5)) < 0.001 && Math.abs(measure(2, 3, 'track-open-top', 0.8) - 4.1660) < 0.0005", value: true },
    { name: 'taglio verso 3: 3,332 V al 50 %, zero al 20 %', fn: "Math.abs(measure(2, 3, 'track-open-bottom', 0.5) - 3.3322) < 0.0005 && Math.abs(measure(2, 3, 'track-open-bottom', 0.2)) < 0.001", value: true },
    { name: 'cursore staccato: zero ovunque, 4,995 V fra 1 e 2', fn: "[0, 0.5, 1].every(p => Math.abs(measure(2, 3, 'wiper-open', p)) < 0.001) && Math.abs(measure(1, 2, 'wiper-open', 0.5) - 4.9950) < 0.0005", value: true },
    { name: 'trimmer da 100 kΩ: 0,7138 V al 50 %, 5 V a fine corsa', fn: "Math.abs(measure(2, 3, 'wrong-value', 0.5) - 0.7138) < 0.0005 && Math.abs(measure(2, 3, 'wrong-value', 1) - 5) < 0.001", value: true },
    { name: 'cursore che gracchia: a riposo uguale al sano', fn: "[0.2, 0.5, 0.8].every(p => Math.abs(measure(2, 3, 'wiper-noisy', p) - measure(2, 3, 'ok', p)) < 1e-9)", value: true },
    { name: 'giro: il sano sale liscio da 0 a 5 V, curvo come vuole il carico', fn: "(s => s.length === 201 && Math.abs(s[0]) < 1e-3 && Math.abs(s[200] - 5) < 1e-3 && s.every((v, i) => !i || v >= s[i - 1] - 1e-9) && Math.abs(s[50] - 1.05097) < 0.0005 && Math.abs(s[100] - 1.99601) < 0.0005 && Math.abs(s[150] - 3.15291) < 0.0005)(sweep('ok'))", value: true },
    { name: 'giro: il cursore che gracchia ha buchi a zero, e fra un buco e l’altro è sano', fn: "((s, h) => s.length === 201 && s.filter((v, i) => i > 20 && i < 180 && v < 0.05).length >= 5 && s.filter((v, i) => Math.abs(v - h[i]) < 1e-9).length >= 140 && s.some((v, i) => i > 0 && s[i - 1] < 0.05 && Math.abs(v - h[i]) < 1e-9 && v > 0.5))(sweep('wiper-noisy'), sweep('ok'))", value: true },
    { name: 'la freccia del cursore ha il colore dei fili, non nero', fn: "getComputedStyle(document.getElementById('wiper-arrow')).fill !== 'rgb(0, 0, 0)'", value: true },
    { name: 'giro: taglio verso 1, zero fino al 70 % e poi su', fn: "(s => s.slice(0, 140).every(v => v < 0.01) && s[140] > 3.5)(sweep('track-open-top'))", value: true },
    { name: 'movimento ridotto: il giro disegna subito tutti i 201 punti', reducedMotion: 'reduce', fn: "(runSweep(), (document.getElementById('scope-trace').getAttribute('d').match(/L/g) || []).length === 200)", value: true },
    { name: 'pagina: il giro disegna la traccia e il sano per confronto', fn: "(setFault('wiper-noisy'), runSweep(), sweptSamples().length === 201 && document.getElementById('scope-ghost').getAttribute('d').length > 100)", value: true },
    { name: 'pagina: tabella, trimmer sbagliato, uscita evidenziata', fn: "(setFault('wrong-value'), setPosition(0.5), document.querySelector('[data-key=vout]').classList.contains('evidence') && !document.querySelector('[data-key=vsup]').classList.contains('changed'))", value: true },
    { name: 'quiz: niente traccia del sano, la riga di quello che si vede', fn: "(document.getElementById('quiz').click(), runSweep(), document.getElementById('scope-ghost').getAttribute('d') === '' && /manopola gira/.test(document.getElementById('observed').textContent))", value: true },
    { name: 'quiz: il giro conta come misura', fn: "(document.getElementById('quiz').click(), runSweep(), document.querySelectorAll('#measurement-log li').length === 2 && /Giro della manopola/.test(document.getElementById('measurement-log').textContent))", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    { name: 'giro guidato, sano al 50 %: uscita 2,00 V (non 2,50), 3,00 V sopra il cursore, 0,6 mA dall’alimentatore', fn: "(setFault('ok'), setPosition(.5), tour.open(false), tour.show(2), (r => (tour.close(), setProbes(2, 3), r))((s => s.length === 5 && s[0].amps === '0,6 mA' && s[1].volts === '2,00 V' && s[1].text.includes('2,50 V') && s[2].volts === '3,00 V' && /3,00\\s*V/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato: pista interrotta in alto, zero al 50 % e 4,17 V all’80 %; trimmer da 100 kΩ, 0,71 V', fn: "(setFault('track-open-top'), setPosition(.5), tour.open(false), (a => (setPosition(.8), (b => (setFault('wrong-value'), setPosition(.5), (c => (tour.close(), setFault('ok'), a && b && c))((s => s[1].volts === '0,71 V' && s[2].volts === '4,28 V' && s[1].text.includes('100 kΩ'))(tour.state().steps))))((s => s[1].volts === '4,17 V' && s[1].title.includes('all’80 %') && s[1].text.includes('3,45 V'))(tour.state().steps))))((s => s[1].volts === '0,00 V' && s[2].volts === '5,00 V' && s[0].ohms === 'aperto')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 4 && tour.state().steps.every(s => !/100 kΩ|i buchi li vedi|la strada è interrotta|di carico sotto/.test(s.text))))", value: true },
  ],
  // Laboratorio di sezione: lato A come il laboratorio del relè (senza lampada), lato B 24 V, contatto 0,05 Ω
  // (bruciato 5 Ω), lampada 48 Ω, con un'altra massa. Conto indipendente in Python (Newton con jacobiano numerico
  // per il lato A, partitore a mano per il lato B, colpo con Runge–Kutta 4, L 0,2 H):
  //   sano chiuso: bobina 11,9407, C–E 0,0593, B–E 0,7484, contatto 0,0250, lampada 23,9750;
  //   contatti bruciati: contatto 2,2641, lampada 21,7358; transistor in corto, comando aperto: bobina 11,9997;
  //   colpo col diodo: picco 12,8009 V, finito in 1,48 ms.
  'relay-lab.html': [
    { name: 'sano: bobina 11,9407 V, C–E 0,0593 V', fn: "Math.abs(measure(4, 3, 'ok', true) - 11.9407) < 0.0005 && Math.abs(measure(3, 5, 'ok', true) - 0.0593) < 0.0005", value: true },
    { name: 'sano: contatto 25 mV, lampada 23,975 V', fn: "Math.abs(measure(6, 7, 'ok', true) - 0.0250) < 0.0002 && Math.abs(measure(7, 8, 'ok', true) - 23.9750) < 0.0005", value: true },
    { name: 'sano, comando aperto: contatto 24 V, lampada 0', fn: "Math.abs(measure(6, 7, 'ok', false) - 23.9999) < 0.0005 && Math.abs(measure(7, 8, 'ok', false)) < 0.001", value: true },
    { name: 'contatti bruciati: 2,2641 V sul contatto', fn: "measure(6, 7, 'contact-burnt', true)", value: 2.2641, tol: 0.0005 },
    { name: 'R di base aperta: 4,4258 V su di lei, B–E zero', fn: "Math.abs(measure(1, 2, 'rb-open', true) - 4.4258) < 0.0005 && Math.abs(measure(2, 5, 'rb-open', true)) < 0.001", value: true },
    { name: 'transistor in corto, comando aperto: bobina 11,9997 V, lampada accesa', fn: "Math.abs(measure(4, 3, 'ce-short', false) - 11.9997) < 0.0005 && Math.abs(measure(7, 8, 'ce-short', false) - 23.9750) < 0.0005", value: true },
    { name: 'contatti incollati, comando aperto: bobina zero, lampada accesa', fn: "Math.abs(measure(4, 3, 'contact-stuck', false)) < 0.001 && Math.abs(measure(7, 8, 'contact-stuck', false) - 23.9750) < 0.0005", value: true },
    { name: 'diodo girato: bobina 0,9224 V, C–E 11,0776 V', fn: "Math.abs(measure(4, 3, 'diode-reversed', true) - 0.9224) < 0.0005 && Math.abs(measure(3, 5, 'diode-reversed', true) - 11.0776) < 0.0005", value: true },
    { name: 'alimentatore B spento: 6 → 8 zero, lato A sano', fn: "Math.abs(measure(6, 8, 'supply-b-off', true)) < 1e-9 && Math.abs(measure(4, 3, 'supply-b-off', true) - 11.9407) < 0.0005", value: true },
    { name: 'lampada bruciata: tutti i 24 V su di lei, contatto zero', fn: "Math.abs(measure(7, 8, 'lamp-open', true) - 24) < 0.001 && Math.abs(measure(6, 7, 'lamp-open', true)) < 0.001", value: true },
    { name: 'un puntale per parte: nessun numero', fn: "[[3, 8], [6, 5], [1, 7], [4, 6]].every(([r, b]) => Number.isNaN(measure(r, b, 'ok', true)))", value: true },
    { name: 'oscilloscopio: col diodo il colpo si ferma a 12,80 V e dura 1,5 ms', fn: "(t => Math.abs(t.peak - 12.8009) < 0.001 && Math.abs(t.duration - 0.00148) < 0.00003 && Math.abs(t.final - 12) < 0.001 && !t.killed)(scopeTrace('ok', 'open'))", value: true },
    { name: 'oscilloscopio: senza diodo oltre 45 V, poi il transistor in corto', fn: "(t => t.peak > 45 && t.killed && t.final < 0.01)(scopeTrace('diode-missing', 'open'))", value: true },
    { name: 'oscilloscopio: transistor in corto, nessun colpo', fn: "(t => t.kick === null && t.peak < 0.01)(scopeTrace('ce-short', 'open'))", value: true },
    { name: 'oscilloscopio: diodo girato, nessun colpo', fn: "scopeTrace('diode-reversed', 'open').kick === null", value: true },
    { name: 'pagina: diodo mancante, apri: transistor in corto, lampada accesa, riga del 45 V', fn: "(setFault('diode-missing'), setSwitch(false), transistorKilled() && relayEngaged() && +document.getElementById('lamp-fill').getAttribute('opacity') > 0.95 && !document.getElementById('scope-limit').hasAttribute('hidden') && /oltre 45/.test(document.getElementById('scope-peak').textContent))", value: true },
    { name: 'pagina: sano, apri: 12,80 V sull’oscilloscopio, lampada spenta', fn: "(setFault('ok'), setSwitch(false), !transistorKilled() && !relayEngaged() && /12,80/.test(document.getElementById('scope-peak').textContent) && document.getElementById('scope-limit').hasAttribute('hidden') && +document.getElementById('lamp-fill').getAttribute('opacity') < 0.01)", value: true },
    { name: 'pagina: un guasto nuovo ripara il transistor e pulisce l’oscilloscopio', fn: "(setFault('diode-missing'), setSwitch(false), setFault('diode-missing'), !transistorKilled() && document.getElementById('scope-trace').getAttribute('d') === '' && document.getElementById('kick-note').textContent === '')", value: true },
    { name: 'pagina: un puntale per parte, il display lo dice', fn: "(setFault('ok'), setProbes(3, 8), document.getElementById('big').dataset.volts === 'NaN' && /masse sono separate/.test(document.getElementById('probe-reading').textContent))", value: true },
    { name: 'pagina: tabella, contatti bruciati, contatto evidenziato e bobina no', fn: "(setFault('contact-burnt'), document.querySelector('[data-key=vcontact]').classList.contains('evidence') && !document.querySelector('[data-key=vcoil]').classList.contains('changed'))", value: true },
    { name: 'quiz: la riga di quello che si vede resta, la traccia sana no', fn: "(document.getElementById('quiz').click(), setSwitch(false), (o => /Lampada (accesa|spenta)/.test(o.textContent) && /relè/.test(o.textContent))(document.getElementById('observed')) && document.getElementById('scope-ghost').getAttribute('d') === '')", value: true },
    { name: 'quiz: diodo mancante e transistor in corto sono gemelli', fn: "quizVerdict('ce-short', 'diode-missing').startsWith('Quasi') && quizVerdict('diode-missing', 'ce-short').startsWith('Quasi') && quizVerdict('lamp-open', 'ce-short') === 'Non è questo.'", value: true },
    { name: 'risolutore: numeri finiti dalla stessa parte, nessun numero a cavallo', fn: "(() => { for (const on of [true, false]) for (const k of [false, true]) for (const f of ['ok','rb-open','ce-short','coil-open','diode-missing','diode-reversed','supply-b-off','contact-burnt','contact-stuck','lamp-open']) for (let r = 1; r <= 8; r++) for (let b = 1; b <= 8; b++) { const v = measure(r, b, f, on, k), same = (r <= 5) === (b <= 5); if (same ? !Number.isFinite(v) : !Number.isNaN(v)) return false; } return true; })()", value: true },
    { name: 'oscilloscopio: 501 campioni; prima dell’apertura 0,0593 V, poi 12,791 a 0,1 ms e 12,685 a 1 ms', fn: "(t => t.samples.length === 501 && Math.abs(t.samples[40] - 0.0593) < 0.0005 && Math.abs(t.samples[60] - 12.7909) < 0.005 && Math.abs(t.samples[150] - 12.6849) < 0.005 && Math.abs(t.samples[400] - 12) < 0.001 && t.peak === Math.max(...t.samples))(scopeTrace('ok', 'open'))", value: true },
    { name: 'oscilloscopio: alla chiusura il collettore scende da 12 a 0,0593 V', fn: "(t => Math.abs(t.samples[10] - 12) < 0.001 && Math.abs(t.samples[100] - 0.0593) < 0.0005)(scopeTrace('ok', 'close'))", value: true },
    { name: 'oscilloscopio e tester d’accordo sul collettore appeso (bobina aperta, comando aperto)', fn: "Math.abs(scopeTrace('coil-open', 'open').final - measure(3, 5, 'coil-open', false)) < 0.001", value: true },
    { name: 'movimento ridotto: la traccia intera disegnata subito', reducedMotion: 'reduce', fn: "(setSwitch(false), (document.getElementById('scope-trace').getAttribute('d').match(/L/g) || []).length === 500)", value: true },
    { name: 'contatti incollati, comando aperto: la bobina non tira, il contatto resta chiuso, niente «clic»', fn: "(setFault('contact-stuck'), setSwitch(false), !coilPulled() && relayEngaged() && /non tira/.test(document.getElementById('observed').textContent))", value: true },
    { name: 'quiz: le frecce delle correnti non si vedono', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), window.quizFault === 'ok' && [...document.querySelectorAll('#coil-arrows, #lamp-arrows, #base-arrows')].every(g => g.style.opacity === '0'))", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    { name: 'giro guidato, sano: bobina 11,94 V e 29,9 mA, nessuna lettura fra i due lati, lampada 23,98 V e 499 mA', fn: "(setFault('ok'), tour.open(false), tour.show(4), (r => (tour.close(), setProbes(4, 3), r))(((s, big) => s.length === 10 && s[3].volts === '11,94 V' && s[3].amps === '29,9 mA' && s[4].volts === '– – –' && s[5].volts === '24,00 V' && s[6].ohms === '0,05 Ω' && s[7].volts === '23,98 V' && s[7].amps === '499 mA' && s[8].volts === '12,80 V' && !/\\d/.test(big))(tour.state().steps, document.getElementById('big').textContent)))", value: true },
    { name: 'giro guidato: transistor in corto, zero tondo con 30 mA; alimentatore B spento; lampada bruciata, 24,00 V e contatto a zero', fn: "(setFault('ce-short'), tour.open(false), (a => (setFault('supply-b-off'), (b => (setFault('lamp-open'), (c => (tour.close(), setFault('ok'), a && b && c))((s => s[6].volts === '0,00 V' && s[7].volts === '24,00 V' && s[7].ohms === 'interrotta')(tour.state().steps))))((s => s[5].volts === '0,00 V' && s[3].volts === '11,94 V' && s[7].text.includes('Manca l’alimentatore'))(tour.state().steps))))((s => s[2].volts === '0,00 V' && s[2].amps === '30 mA' && s[2].text.includes('un filo solo'))(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 8 && tour.state().steps.every(s => !/è lei la diga|È il diodo|puntine|Scotta|Clic: il contatto|Il colpo|filamento/.test(s.title + s.text))))", value: true },
  ],
  // Laboratorio del relè: comando 5 V con 25 Ω, 1 kΩ di base, NPN di Ebers–Moll (IS 1e-14 A, guadagno 100),
  // bobina 400 Ω col diodo (IS 1e-9 A, N 1,8), contatto 0,05 Ω (bruciato 5 Ω), lampada 24 Ω.
  // Valori attesi da un conto indipendente in Python (Newton con jacobiano numerico, voltmetro da 10 MΩ fra i puntali):
  //   sano chiuso: bobina 11,941, C–E 0,0593, B–E 0,748, R di base 4,148, contatto 0,0249, lampada 11,975;
  //   contatto bruciato: 12 × 5 / 29 = 2,069 sul contatto; diodo girato: bobina 0,922, C–E 11,078;
  //   bobina aperta: 11,982 sulla bobina; aperta e comando aperto: C–E 0,0101.
  'relay-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (gs => gs.length > 0 && gs.every(g => g.style.opacity === '0') && (document.getElementById('verify').click(), gs.some(g => g.style.opacity === '1')))([...document.querySelectorAll('#circuit [id$=\"-arrows\"]')]))", value: true },
    { name: 'sano: bobina ≈ 11,94 V', fn: "measure(1, 4, 'ok', true)", value: 11.9407, tol: 0.003 },
    { name: 'sano: collettore–emettitore ≈ 0,059 V', fn: "measure(4, 6, 'ok', true)", value: 0.0593, tol: 0.002 },
    { name: 'sano: contatto ≈ 25 mV', fn: "measure(1, 5, 'ok', true)", value: 0.0249, tol: 0.001 },
    { name: 'sano, comando aperto: contatto 12 V, lampada 0', fn: "Math.abs(measure(1, 5, 'ok', false) - 12) < 0.01 && Math.abs(measure(5, 6, 'ok', false)) < 0.01", value: true },
    { name: 'contatti bruciati: 2,07 V sul contatto, lampada 9,93 V', fn: "Math.abs(measure(1, 5, 'contact-burnt', true) - 2.069) < 0.003 && Math.abs(measure(5, 6, 'contact-burnt', true) - 9.931) < 0.003", value: true },
    { name: 'contatti incollati, comando aperto: lampada accesa, bobina 0', fn: "Math.abs(measure(5, 6, 'contact-stuck', false) - 11.975) < 0.003 && Math.abs(measure(1, 4, 'contact-stuck', false)) < 0.01", value: true },
    { name: 'bobina aperta: 11,98 V sulla bobina, lampada spenta', fn: "Math.abs(measure(1, 4, 'coil-open', true) - 11.982) < 0.003 && Math.abs(measure(5, 6, 'coil-open', true)) < 0.01", value: true },
    { name: 'bobina aperta, comando aperto: C–E ≈ 0 invece di 12', fn: "measure(4, 6, 'coil-open', false)", value: 0.0101, tol: 0.003 },
    { name: 'diodo girato: bobina 0,92 V, C–E 11,08 V', fn: "Math.abs(measure(1, 4, 'diode-reversed', true) - 0.9224) < 0.003 && Math.abs(measure(4, 6, 'diode-reversed', true) - 11.0776) < 0.003", value: true },
    { name: 'R di base aperta: B–E 0, R ≈ 4,43 V', fn: "Math.abs(measure(3, 6, 'rb-open', true)) < 0.01 && Math.abs(measure(2, 3, 'rb-open', true) - 4.4258) < 0.005", value: true },
    { name: 'diodo mancante, prima dell’apertura: uguale a sano', fn: "[[1,4],[4,6],[1,5]].every(([r,b]) => Math.abs(measure(r, b, 'diode-missing', true) - measure(r, b, 'ok', true)) < 1e-9)", value: true },
    { name: 'colpo col diodo: 12 + 1,8 × 25,85 mV × ln(3e7) ≈ 12,80 V', fn: 'coilKick(true)', value: 12.802, tol: 0.003 },
    { name: 'pagina: diodo mancante, apri il comando: transistor in corto, lampada accesa', fn: "(setFault('diode-missing'), setProbes(4, 6), setSwitch(false), transistorKilled() && relayEngaged() && Math.abs(+document.getElementById('big').dataset.volts) < 0.01 && +document.getElementById('lamp-fill').getAttribute('opacity') > 0.95)", value: true },
    { name: 'pagina: sano, apri il comando: il diodo ferma il colpo, lampada spenta', fn: "(setFault('ok'), setSwitch(false), !transistorKilled() && !relayEngaged() && /12,80\\s*V/.test(document.getElementById('kick-note').textContent) && +document.getElementById('lamp-fill').getAttribute('opacity') < 0.01)", value: true },
    { name: 'pagina: un guasto nuovo ripara il transistor', fn: "(setFault('diode-missing'), setSwitch(false), setFault('diode-missing'), !transistorKilled() && relayEngaged() && document.getElementById('switch').dataset.on === '1')", value: true },
    { name: 'pagina: tabella, contatti bruciati, contatto evidenziato', fn: "(setFault('contact-burnt'), document.querySelector('[data-key=vcontact]').classList.contains('evidence') && !document.querySelector('[data-key=vcoil]').classList.contains('changed'))", value: true },
    { name: 'risolutore: converge in ogni caso e con ogni coppia di puntali', fn: "(() => { for (const on of [true, false]) for (const k of [false, true]) for (const f of ['ok','rb-open','coil-open','diode-missing','diode-reversed','contact-burnt','contact-stuck']) for (let r = 1; r <= 6; r++) for (let b = 1; b <= 6; b++) measure(r, b, f, on, k); return true; })()", value: true },
    // Revisione della sezione 3, punti 1, 10 e 12.
    { name: 'diodo girato: all’apertura nessun «il diodo ha fermato il colpo»', fn: "(setFault('diode-reversed'), setSwitch(false), !/fermato il colpo/.test(document.getElementById('kick-note').textContent))", value: true },
    { name: 'un guasto nuovo cancella il testo del colpo vecchio', fn: "(setFault('diode-missing'), setSwitch(false), setFault('ok'), document.getElementById('kick-note').textContent === '' && document.getElementById('kick-note').hidden)", value: true },
    { name: 'quiz: la riga di quello che si vede resta, col relè e la lampada', fn: "(document.getElementById('quiz').click(), (o => !o.hidden && /Lampada (accesa|spenta)/.test(o.textContent) && /relè/.test(o.textContent))(document.getElementById('observed')))", value: true },
    { name: 'contatti incollati, comando aperto: la bobina non tira, il contatto resta chiuso, niente «clic»', fn: "(setFault('contact-stuck'), setSwitch(false), !coilPulled() && relayEngaged() && /non tira/.test(document.getElementById('observed').textContent))", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    { name: 'giro guidato, sano: base 4,15 mA, bobina 11,94 V e 29,9 mA, contatto 0,05 Ω, lampada 499 mA, colpo 12,80 V', fn: "(setFault('ok'), tour.open(false), tour.show(3), (r => (tour.close(), r))((s => s.length === 8 && s[0].amps === '4,15 mA' && s[3].volts === '11,94 V' && s[3].amps === '29,9 mA' && s[4].ohms === '0,05 Ω' && s[5].amps === '499 mA' && s[6].volts === '12,80 V' && /11,94\\s*V/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato: diodo girato, 409 mA e 4,5 W sul transistor; contatti bruciati, 5 Ω; incollati, chiuso a bobina spenta', fn: "(setFault('diode-reversed'), tour.open(false), (a => (setFault('contact-burnt'), (b => (setFault('contact-stuck'), setSwitch(false), (c => (tour.close(), setFault('ok'), a && b && c))((s => s[3].volts === '0,00 V' && s[4].volts === '0,02 V' && s[4].text.includes('rimasto chiuso da solo'))(tour.state().steps))))((s => s[4].volts === '2,07 V' && s[4].ohms === '5 Ω' && s[5].volts === '9,93 V')(tour.state().steps))))((s => s[2].amps === '409 mA' && s[2].text.includes('4,5 W') && s[3].volts === '0,92 V')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 6 && tour.state().steps.every(s => !/è lei la diga|È il diodo|puntine|Scotta|Clic: il contatto|Il colpo/.test(s.title + s.text))))", value: true },
  ],
  'resistor.html': [
    { name: '12 V, 1 kΩ → 12 mA', js: [setRange('v', 12), 'setOhms(1000)'], amps: 0.012 },
    { name: '9 V, 470 Ω → 19 mA', js: [setRange('v', 9), 'setOhms(470)'], amps: 0.01915 },
    { name: '5 V, 10 Ω → 500 mA', js: [setRange('v', 5), 'setOhms(10)'], amps: 0.5 },
    // Punto 19. P = V² ÷ R: 12² / 10 = 144 / 10 = 14,4 W; 9² / 470 = 81 / 470 = 0,1723 W. Nominale di partenza ¼ W.
    { name: 'potenza: modello 12 V, 10 Ω → 14,4 W', fn: 'power(12, 10)', value: 14.4, tol: 1e-9 },
    { name: 'potenza: 12 V, 10 Ω → 14,4 W mostrati', fn: `(setOhms(10), ${setV(12)}, (o => Math.abs(+o.dataset.watts - 14.4) < 1e-9 && /14,4\\s*W/.test(o.textContent))(document.getElementById('power')))`, value: true },
    { name: 'potenza: 12 V, 10 Ω → avviso su ¼ W', fn: `(setOhms(10), ${setV(12)}, document.getElementById('power').dataset.over === '1' && !document.getElementById('power-warning').hidden && /Scalda troppo/.test(document.getElementById('power-warning').textContent))`, value: true },
    { name: 'potenza: 9 V, 470 Ω → 0,17 W', fn: `(setOhms(470), ${setV(9)}, +document.getElementById('power').dataset.watts)`, value: 81 / 470, tol: 1e-9 },
    { name: 'potenza: 9 V, 470 Ω → «0,17 W», nessun avviso', fn: `(setOhms(470), ${setV(9)}, /0,17\\s*W/.test(document.getElementById('power').textContent) && document.getElementById('power').dataset.over === '0' && document.getElementById('power-warning').hidden)`, value: true },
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
    // Punto 21. E = ½·C·V²: 0,5 × 470e-6 × 325² = 0,5 × 470e-6 × 105625 = 24,822 J.
    // P iniziale = V² / R = 105625 / 22000 = 4,801 W; 5·R·C = 5 × 22000 × 470e-6 = 51,7 s.
    { name: 'scarica: 470 µF a 325 V → 24,8 J', fn: 'discharge(470e-6, 325, 22000).joules', value: 24.822, tol: 0.001 },
    { name: 'scarica: 22 kΩ a 325 V → 4,8 W all’inizio', fn: 'discharge(470e-6, 325, 22000).watts', value: 4.80114, tol: 1e-4 },
    { name: 'scarica: 5·R·C con 22 kΩ e 470 µF = 51,7 s', fn: 'discharge(470e-6, 325, 22000).seconds', value: 51.7, tol: 1e-6 },
    // Con 10 kΩ: 105625 / 10000 = 10,5625 W; 5 × 10000 × 470e-6 = 23,5 s.
    { name: 'scarica: 10 kΩ a 325 V → 10,6 W e 23,5 s', fn: '(d => Math.abs(d.watts - 10.5625) < 1e-9 && Math.abs(d.seconds - 23.5) < 1e-9)(discharge(470e-6, 325, 10000))', value: true },
    // Esempio guidato: 1000 µF a 12 V con 1 kΩ: 0,5 × 1e-3 × 144 = 0,072 J; 144 / 1000 = 0,144 W; 5 s.
    { name: 'scarica facile: 1000 µF, 12 V, 1 kΩ', fn: '(d => Math.abs(d.joules - 0.072) < 1e-12 && Math.abs(d.watts - 0.144) < 1e-12 && Math.abs(d.seconds - 5) < 1e-12)(discharge(1000e-6, 12, 1000))', value: true },
    // Punto 22 (seconda revisione). 4700 µF, 400 V, 100 Ω: 0,5 × 4,7e-3 × 160000 = 376 J; 160000 / 100 = 1600 W,
    // oltre i 100 W della resistenza più grossa: niente «almeno 100 W», si chiede di aumentarla.
    // Resistenza per 10 W: 160000 / 10 = 16000 Ω → «16 kΩ».
    { name: 'scarica: 4700 µF, 400 V, 100 Ω → 376 J e 1600 W', fn: '(d => Math.abs(d.joules - 376) < 1e-9 && Math.abs(d.watts - 1600) < 1e-9)(discharge(4700e-6, 400, 100))', value: true },
    { name: 'pagina: 400 V con 100 Ω → troppa potenza, aumentala a 16 kΩ, niente «almeno 100 W»', fn: `(${setRange('dc', 5)}, ${setRange('dv', 5)}, ${setRange('dr', 0)}, (a => a.dataset.tooMuch === '1' && /1600\\s*W/.test(a.textContent) && /aumentala/.test(a.textContent) && /16 kΩ/.test(a.textContent) && !/almeno 100 W/.test(a.textContent))(document.getElementById('d-advice')))`, value: true },
    // 160 V con 470 Ω: 25600 / 470 = 54,5 W → «almeno 100 W» va ancora bene (è nell'elenco).
    { name: 'pagina: 160 V con 470 Ω → 54,5 W, resistenza da 100 W', fn: `(${setRange('dc', 2)}, ${setRange('dv', 3)}, ${setRange('dr', 1)}, (a => a.dataset.tooMuch === '0' && /almeno 100 W/.test(a.textContent))(document.getElementById('d-advice')))`, value: true },
    // 325 V con 1 kΩ: 105625 / 1000 = 105,6 W, appena sopra i 100 W: troppa. 105625 / 10 = 10562,5 → 10,6 kΩ.
    { name: 'pagina: 325 V con 1 kΩ → 105,6 W, troppa; almeno 10,6 kΩ', fn: `(${setRange('dc', 2)}, ${setRange('dv', 4)}, ${setRange('dr', 2)}, (a => a.dataset.tooMuch === '1' && /10,6 kΩ/.test(a.textContent))(document.getElementById('d-advice')))`, value: true },
    { name: 'pagina: calcolatore di partenza mostra 24,8 J e chiede 5 W e 325 V', fn: "/24,8\\s*J/.test(document.getElementById('d-energy').textContent) && /almeno 5 W/.test(document.getElementById('d-advice').textContent) && /325 V/.test(document.getElementById('d-advice').textContent)", value: true },
  ],
  'inductor.html': [
    { name: 'a regime 120 mA', fn: 'model(10, 0.1)', value: 0.12 },
    { name: '100 mH dopo 1 ms → 76 mA', fn: 'model(0.001, 0.1)', value: 0.12 * (1 - Math.exp(-1)) },
    { name: 'apertura senza diodo → 1200 V', fn: 'spike(0.12, false)', value: 1200 },
    { name: 'apertura con diodo → 0,7 V', fn: 'spike(0.12, true)', value: 0.7 },
    { name: 'pagina: chiudi, aspetta, apri senza diodo → spike 1200 V mostrato', flow: 'nodiode', volts: 1200 },
    { name: 'pagina: col diodo → spike 0,7 V mostrato', flow: 'diode', volts: 0.7 },
    // Punto 9. Scarica nel diodo con Vf = 0,7 V costante, R = 100 Ω, L = 100 mH, I0 = 120 mA.
    // L/R = 1 ms; Vf/R = 7 mA. I(t) = (0,127)·e^(−t/1 ms) − 0,007.
    // t = 1 ms: 0,127 × 0,367879 − 0,007 = 0,046721 − 0,007 = 0,039721 A (39,7 mA).
    // Spegnimento: t = 1 ms × ln(0,127 / 0,007) = 1 ms × ln(18,142857) = 2,8983 ms.
    { name: 'diodo: corrente a 1 ms = 39,7 mA', fn: 'decay(0.001, 0.1, 0.12)', value: 0.039721, tol: 2e-6 },
    { name: 'diodo: corrente a 3 ms = 0', fn: 'decay(0.003, 0.1, 0.12)', value: 0, tol: 1e-12 },
    { name: 'diodo: si spegne a 2,90 ms', fn: 'decayEnd(0.1, 0.12)', value: 0.0028983, tol: 2e-7 },
    { name: 'diodo: corrente appena prima dello spegnimento > 0', fn: 'decay(0.00289, 0.1, 0.12) > 0 && decay(0.00291, 0.1, 0.12) === 0', value: true },
    // Tensione sulle spire −(Vf + I·R): a 0 → −(0,7 + 12) = −12,7 V; a 1 ms → −(0,7 + 3,9721) = −4,6721 V; a 3 ms → 0.
    { name: 'diodo: tensione all’apertura −12,7 V', fn: 'decayVolts(0, 0.1, 0.12)', value: -12.7, tol: 1e-9 },
    { name: 'diodo: tensione a 1 ms −4,67 V', fn: 'decayVolts(0.001, 0.1, 0.12)', value: -4.6721, tol: 2e-4 },
    { name: 'diodo: tensione a 3 ms 0', fn: 'decayVolts(0.003, 0.1, 0.12)', value: 0, tol: 1e-12 },
    // Coerenza: L·di/dt deve essere la tensione sulle spire (derivata numerica centrata a 1 ms e a 2 ms).
    { name: 'diodo: V = L·di/dt a 1 ms', fn: '(t => (h => 0.1 * (decay(t + h, 0.1, 0.12) - decay(t - h, 0.1, 0.12)) / (2 * h) - decayVolts(t, 0.1, 0.12))(1e-7))(0.001)', value: 0, tol: 1e-3 },
    { name: 'diodo: V = L·di/dt a 2 ms', fn: '(t => (h => 0.1 * (decay(t + h, 0.1, 0.12) - decay(t - h, 0.1, 0.12)) / (2 * h) - decayVolts(t, 0.1, 0.12))(1e-7))(0.002)', value: 0, tol: 1e-3 },
    // Con 1 H tutto dura 10 volte tanto: 28,98 ms.
    { name: 'diodo: 1 H si spegne a 29,0 ms', fn: 'decayEnd(1, 0.12)', value: 0.028983, tol: 2e-6 },
    // Pagina: a regime (4,5 s sullo schermo = 7,5 L/R, 119,9 mA), apertura col diodo: il testo dice «circa 2,9 ms».
    { name: 'pagina: col diodo dice «si spegne dopo circa 2,9 ms»', fn: "new Promise(done => { const d = document.getElementById('diode'); if (!d.checked) d.click(); document.getElementById('sw').click(); setTimeout(() => { document.getElementById('sw').click(); setTimeout(() => done(/circa 2,9 ms/.test(document.getElementById('spike-note').textContent) && /circa 2,9 ms/.test(document.getElementById('state-note').textContent)), 100); }, 4500); })", value: true },
  ],
  'transistor-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (gs => gs.length > 0 && gs.every(g => g.style.opacity === '0') && (document.getElementById('verify').click(), gs.some(g => g.style.opacity === '1')))([...document.querySelectorAll('#circuit [id$=\"-arrows\"]')]))", value: true },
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
    { name: 'LED in corto: R del LED ≈ 4,9 V (32 mA)', fn: "measure(1, 5, 'led-short', true)", value: 4.9, tol: 0.08 },
    { name: 'comando morto: base-emettitore 0', fn: "measure(3, 6, 'switch-dead', true)", value: 0, tol: 0.01 },
    { name: 'B-E aperta: base-emettitore alta', fn: "measure(3, 6, 'be-open', true) > 1", value: true },
    { name: 'C-E aperto: LED spento, C-E alta', fn: "measure(4, 6, 'ce-open', true) > 3", value: true },
    { name: 'C-E aperto: base-emettitore 0,65 V, come a collettore senza corrente', fn: "measure(3, 6, 'ce-open', true)", value: 0.651, tol: 0.01 },
    { name: 'C-E aperto e LED aperto: stessa base-emettitore', fn: "Math.abs(measure(3, 6, 'ce-open', true) - measure(3, 6, 'led-open', true)) < 0.002", value: true },
    { name: 'B-E aperta: dall\'emettitore staccato non esce corrente', fn: "(s => Math.abs(s.ib + s.ic) < 1e-9)(solve('be-open', true, 4, 6))", value: true },
    { name: 'B-E aperta: collettore 4,54 V col tester (solo il diodo B-C)', fn: "measure(4, 6, 'be-open', true)", value: 4.540, tol: 0.008 },
    { name: 'pagina: RB aperta, puntali 2→3 mostra 4,43 V', fn: "(setSwitch(true), setFault('rb-open'), setProbes(2, 3), /4,43\\s*V/.test(document.getElementById('big').textContent) && Math.abs(+document.getElementById('big').dataset.volts - 4.43) < 0.01)", value: true },
    { name: 'pagina: tabella misure chiave, LED aperto', fn: "(setFault('led-open'), Math.abs(+document.querySelector('[data-key=vled]').dataset.volts - 4.98) < 0.05)", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    { name: 'giro guidato, sano: nove passi, il transistor in saturazione (45 volte la corrente di base)', fn: "(setFault('ok'), setSwitch(true), tour.open(false), tour.show(6), (r => (tour.close(), r))(tour.state().steps.length === 9 && /19,2 mA, 45 volte tanto/.test(document.getElementById('tour-text').textContent) && /0,12\\s*V/.test(document.getElementById('big').textContent)))", value: true },
    { name: 'giro guidato, C–E interrotto: base a 0,65 V e collettore alto col tester', fn: "(setFault('ce-open'), setSwitch(true), tour.open(false), (r => (tour.close(), r))((s => s[3].volts === '0,65 V' && s[6].volts === '3,57 V' && s[6].ohms === 'aperto')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 8 && tour.state().steps.every(s => s.amps === '?' && !/è interrotta|LED è interrotto|è in corto|sono in corto|è rotto|è staccato/.test(s.text))))", value: true },
  ],
  'resistor-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (gs => gs.length > 0 && gs.every(g => g.style.opacity === '0') && (document.getElementById('verify').click(), gs.some(g => g.style.opacity === '1')))([...document.querySelectorAll('#circuit [id$=\"-arrows\"]')]))", value: true },
    // partitore 9 V, 2 kΩ sopra e 1 kΩ sotto: conti a mano col rapporto
    { name: 'sano: R1 6 V', fn: "measure(1, 2, 'ok')", value: 6.0, tol: 0.01 },
    { name: 'sano: mezzo 3 V', fn: "measure(2, 3, 'ok')", value: 3.0, tol: 0.01 },
    { name: 'R1 aperta: tutti i 9 V su R1', fn: "measure(1, 2, 'r1-open')", value: 9.0, tol: 0.01 },
    { name: 'R1 aperta: R2 zero', fn: "measure(2, 3, 'r1-open')", value: 0, tol: 0.01 },
    { name: 'R2 in corto: R1 prende 9 V', fn: "measure(1, 2, 'r2-short')", value: 9.0, tol: 0.01 },
    { name: 'R2 sbagliata 10 kΩ: mezzo 7,5 V', fn: "measure(2, 3, 'r2-wrong')", value: 7.5, tol: 0.01 },
    { name: 'R1 sbagliata 20 kΩ: mezzo 0,43 V', fn: "measure(2, 3, 'r1-wrong')", value: 9 / 21, tol: 0.01 },
    { name: 'pagina: tabella R2 sbagliata', fn: "(setFault('r2-wrong'), Math.abs(+document.querySelector('[data-key=vr2]').dataset.volts - 7.5) < 0.01)", value: true },
    { name: 'giro guidato, sano: partitore spiegato con Ohm (2 kΩ × 3 mA = 6,0 V)', fn: "(setFault('ok'), tour.open(false), tour.show(1), (r => (tour.close(), r))(tour.state().steps.length === 5 && /2 kΩ × 3 mA = 6,0 V/.test(document.getElementById('tour-text').textContent) && /6,0\\s*V/.test(document.getElementById('big').textContent)))", value: true },
    { name: 'giro guidato, R2 sbagliata: 0,75 mA nelle due, la somma fa 9 V', fn: "(setFault('r2-wrong'), tour.open(false), (r => (tour.close(), r))((s => s[1].amps === '0,75 mA' && s[2].ohms === '10 kΩ' && s[3].text.includes('1,5 V + 7,5 V = 9,0 V'))(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 4 && tour.state().steps.every(s => s.amps === '?' && !/è interrotta|è in corto|dovrebbe valere|20 kΩ|10 kΩ/.test(s.text))))", value: true },
  ],
  'led-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (gs => gs.length > 0 && gs.every(g => g.style.opacity === '0') && (document.getElementById('verify').click(), gs.some(g => g.style.opacity === '1')))([...document.querySelectorAll('#circuit [id$=\"-arrows\"]')]))", value: true },
    // 9 V, 470 Ω, LED rosso: (9 − 1,98) ÷ 470 = 14,9 mA
    { name: 'sano: LED ≈ 1,98 V', fn: "measure(3, 4, 'ok', true)", value: 1.985, tol: 0.03 },
    { name: 'sano: R ≈ 7,0 V (14,9 mA)', fn: "measure(2, 3, 'ok', true)", value: 7.015, tol: 0.03 },
    { name: 'LED girato: tutti i 9 V sul LED', fn: "measure(3, 4, 'led-reversed', true)", value: 9.0, tol: 0.02 },
    { name: 'LED interrotto: R zero', fn: "measure(2, 3, 'led-open', true)", value: 0, tol: 0.01 },
    { name: 'R aperta: letta ≈ 7,5 (LED con 1,5 V)', fn: "measure(2, 3, 'r-open', true)", value: 7.52, tol: 0.08 },
    { name: 'R da 47 Ω: R ≈ 6,9 V (≈ 147 mA)', fn: "measure(2, 3, 'r-too-small', true)", value: 6.9, tol: 0.05 },
    // Punto 12: 0 V sul LED non è una diagnosi certa; la misura che decide è sulla resistenza.
    { name: 'per ripararlo: 0 V sul LED ha più ipotesi, LED in corto compreso', fn: "(t => /0 V sul LED/.test(t) && /LED è in corto/.test(t) && /rosso 2, nero 3/.test(t))(document.querySelector('.repair').textContent)", value: true },
    { name: 'giro guidato, sano: sei passi, la resistenza spiegata con Ohm', fn: "(setFault('ok'), setSwitch(true), tour.open(false), tour.show(2), (r => (tour.close(), r))(tour.state().steps.length === 6 && /470 Ω × 14,9 mA = 7,0 V/.test(document.getElementById('tour-text').textContent) && /7,0\\s*V/.test(document.getElementById('big').textContent) && !document.getElementById('tour-glow').hasAttribute('hidden')))", value: true },
    { name: 'giro guidato: i tre tratti sommati fanno i 9 V della pila', fn: "(setFault('r-too-small'), setSwitch(true), tour.open(false), (r => (tour.close(), r))(tour.state().steps[4].text.includes('= 9,0 V. Sono i 9 V della pila')))", value: true },
    { name: 'giro guidato, resistenza interrotta: il tester la scavalca (7,5 V, 0,8 µA)', fn: "(setFault('r-open'), setSwitch(true), tour.open(false), (r => (tour.close(), r))((s => s.volts === '7,5 V' && s.amps === '0,8 µA' && s.ohms === 'interrotta')(tour.state().steps[2])))", value: true },
    { name: 'giro guidato: segue il cambio di guasto e si chiude toccando un punto', fn: "(setFault('ok'), tour.open(false), tour.show(3), setFault('led-open'), (a => (document.querySelector('[data-red=\"2\"]').click(), a && !tour.state().active && document.getElementById('tour').hidden))(tour.state().active && tour.state().index === 3 && tour.state().steps[3].volts === '9,0 V'))", value: true },
    { name: 'giro guidato: la pausa ferma l\'orologio e resta scelta al giro dopo', fn: "(setFault('ok'), localStorage.removeItem('tour-paused'), tour.open(true), document.getElementById('tour-pause').click(), (a => (tour.close(), tour.open(), (b => (tour.close(), localStorage.removeItem('tour-paused'), a && b))(!tour.state().playing)))(!tour.state().playing && /Riprendi/.test(document.getElementById('tour-pause').textContent)))", value: true },
    { name: 'aiuto da casa nel quiz: nessun passo nomina il guasto né mostra correnti', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 5 && tour.state().steps.every(s => s.amps === '?' && s.ohms === '?' && !/interrott[oa] dentro|montato al contrario|47 Ω|non chiude/.test(s.text))))", value: true },
  ],
  'diode-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (gs => gs.length > 0 && gs.every(g => g.style.opacity === '0') && (document.getElementById('verify').click(), gs.some(g => g.style.opacity === '1')))([...document.querySelectorAll('#circuit [id$=\"-arrows\"]')]))", value: true },
    // 9 V, 1 kΩ, diodo al silicio: 0,69 V e 8,3 mA
    { name: 'sano: diodo ≈ 0,69 V', fn: "measure(3, 4, 'ok', true)", value: 0.69, tol: 0.02 },
    { name: 'sano: R ≈ 8,31 V', fn: "measure(2, 3, 'ok', true)", value: 8.31, tol: 0.02 },
    { name: 'diodo aperto: tutto sul diodo', fn: "measure(3, 4, 'd-open', true)", value: 9.0, tol: 0.02 },
    { name: 'diodo in corto: 9 V sulla R', fn: "measure(2, 3, 'd-short', true)", value: 9.0, tol: 0.02 },
    { name: 'prova diodi sano: 0,59 V diritto', fn: "diodeTest('ok', true)", value: 0.592, tol: 0.03 },
    { name: 'prova diodi sano: OL al contrario', fn: "diodeTest('ok', false) === Infinity", value: true },
    { name: 'prova diodi girato: 0,59 V al contrario', fn: "diodeTest('d-reversed', false)", value: 0.592, tol: 0.03 },
    { name: 'giro guidato, sano: otto passi, 1 kΩ × 8,31 mA = 8,3 V', fn: "(setFault('ok'), setSwitch(true), tour.open(false), tour.show(2), (r => (tour.close(), r))(tour.state().steps.length === 8 && /1 kΩ × 8,31 mA = 8,3 V/.test(document.getElementById('tour-text').textContent)))", value: true },
    { name: 'giro guidato, diodo girato: la prova diodi a puntali scambiati legge 0,59 V sul tester', fn: "(setFault('d-reversed'), tour.open(false), tour.show(6), (r => (tour.show(3), (b => (tour.close(), r && b))(/9\\s*V/.test(document.getElementById('big').textContent))))(tour.state().steps[6].volts === '0,59 V' && tour.state().steps[5].volts === 'OL' && /0,59\\s*V/.test(document.getElementById('big').textContent)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 7 && tour.state().steps.every(s => !/interrotto dentro|montato al contrario|è in corto|non chiude/.test(s.text))))", value: true },
  ],
  'capacitor-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (gs => gs.length > 0 && gs.every(g => g.style.opacity === '0') && (document.getElementById('verify').click(), gs.some(g => g.style.opacity === '1')))([...document.querySelectorAll('#circuit [id$=\"-arrows\"]')]))", value: true },
    // 9 V, 10 kΩ, 100 µF: R·C = 1 s
    { name: 'sano: dopo 1 s ≈ 5,7 V (63 %)', fn: "measure(3, 4, 'ok', true, 1)", value: 9 * (1 - Math.exp(-1)), tol: 0.05 },
    { name: 'sano: a regime ≈ 9 V', fn: "measure(3, 4, 'ok', true, 10)", value: 9.0, tol: 0.02 },
    { name: 'aperto: 9 V subito (50 ms)', fn: "measure(3, 4, 'c-open', true, 0.05)", value: 9.0, tol: 0.02 },
    { name: 'in corto (10 Ω): quasi zero', fn: "measure(3, 4, 'c-short', true, 10)", value: 0.009, tol: 0.005 },
    { name: 'perde (10 kΩ): si ferma a 4,5 V', fn: "measure(3, 4, 'c-leak', true, 10)", value: 4.5, tol: 0.02 },
    { name: 'perde: dopo 1 s 3,9 V', fn: "measure(3, 4, 'c-leak', true, 1)", value: 4.5 * (1 - Math.exp(-2)), tol: 0.05 },
    { name: 'giro guidato, sano: sette passi; la carica riparte da scarico con le caselle vive (tempo)', fn: "(setFault('ok'), tour.open(false), tour.show(2), (r => (tour.close(), r))(tour.state().steps.length === 7 && document.getElementById('tour-ohms').previousElementSibling.textContent === 'Tempo' && /1 s è al 63 %: 5,7 V/.test(document.getElementById('tour-text').textContent) && typeof tour.state().steps[2].live === 'function' && /^0,\\d+ V$/.test(tour.state().steps[2].live().volts)))", value: true },
    { name: 'giro guidato, condensatore che perde: a regime 4,5 V e 0,45 mA che passano per sempre', fn: "(setFault('c-leak'), tour.open(false), (r => (tour.close(), r))((s => s[3].volts === '4,5 V' && s[3].amps === '0,45 mA' && s[4].volts === '4,5 V')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 6 && tour.state().steps.every(s => !/nel corto|nella perdita|non chiude|senza capacità|in corto/.test(s.text))))", value: true },
  ],
  'inductor-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (gs => gs.length > 0 && gs.every(g => g.style.opacity === '0') && (document.getElementById('verify').click(), gs.some(g => g.style.opacity === '1')))([...document.querySelectorAll('#circuit [id$=\"-arrows\"]')]))", value: true },
    SCOPE_BOX,
    // 12 V, bobina 100 Ω + 100 mH, diodo di ricircolo; 0,5 Ω di fili
    { name: 'sano: bobina ≈ 11,94 V (119 mA)', fn: "measure(1, 2, 'ok', true)", value: 12 * 100 / 100.5, tol: 0.03 },
    { name: 'sano, comando aperto: punto 2 a 12 V', fn: "measure(2, 3, 'ok', false)", value: 12.0, tol: 0.02 },
    { name: 'bobina aperta, comando aperto: 2 a 0', fn: "measure(2, 3, 'coil-open', false)", value: 0, tol: 0.1 },
    { name: 'picco col diodo ≈ 12,8 V', fn: "peakOnOpen('ok')", value: 12.8, tol: 0.2 },
    { name: 'picco senza diodo ≈ 1200 V', fn: "peakOnOpen('diode-missing')", value: 1194, tol: 15 },
    { name: 'diodo girato: positivo ≈ 1 V', fn: "measure(1, 3, 'diode-reversed', true)", value: 1.06, tol: 0.1 },
    // Punto 1. Il coccodrillo dell'oscilloscopio è fisso sulla massa (punto 3): l'avviso esiste e resta nascosto.
    { name: 'oscilloscopio: avviso del nero presente e nascosto', fn: "(w => !!w && w.hidden === true && window.scopeBlack === 3)(document.getElementById('scope-ground-warn'))", value: true },
    { name: 'oscilloscopio: riquadro «Con un oscilloscopio vero»', fn: "(a => !!a && a.closest('section.scope') !== null && /Con un oscilloscopio vero/.test(a.textContent))(document.querySelector('.scope-real'))", value: true },
    { name: 'giro guidato, sano: sette passi, 119 mA a regime e colpo a 12,8 V acquisito dall\'oscilloscopio', fn: "(setFault('ok'), tour.open(false), tour.show(4), (r => (tour.close(), setSwitch(true), r))((s => s.length === 7 && s[1].amps === '119 mA' && s[4].volts === '12,8 V' && document.getElementById('tour-volts').previousElementSibling.textContent === 'Picco')(tour.state().steps)))", value: true },
    { name: 'giro guidato, diodo mancante: arco a 1207,8 V; bobina interrotta: nessun colpo e 0,03 V a comando aperto', fn: "(setFault('diode-missing'), tour.open(false), (a => (setFault('coil-open'), (b => (tour.close(), a && b))((s => s[4].volts === '0,03 V' && s[5].volts === '0,03 V' && s[1].ohms === 'interrotta')(tour.state().steps))))(tour.state().steps[4].volts === '1207,8 V'))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 5 && tour.state().steps.every(s => !/è interrotta, è|diodo girato|è girato|manca\\.|Senza diodo/.test(s.text))))", value: true },
  ],
  'bridge-rectifier.html': [
    // Scheda del ponte (primo giro, zero comune): il secondario fra i suoi capi e l'uscita fra + e − non hanno un riferimento
    // comune; con le masse comuni un coccodrillo su un capo e uno sul − cortocircuitano un diodo (come D3 in corto).
    { name: 'oscilloscopio: due riferimenti dichiarati, mai coccodrilli su secondario e −', fn: "(t => /due riferimenti/.test(t) && /non è un punto comune/.test(t) && /mezza onda/.test(t) && /A−B/.test(t) && /in corto un diodo/.test(t))(document.getElementById('scope-zero-note').textContent) && /non hanno lo stesso riferimento/.test(document.getElementById('scope-desc').textContent)", value: true },
    // modello della scheda: 0,7 V fissi per diodo, carico a corrente costante, 50 Hz
    { name: '12 V, 1000 µF, a vuoto: 15,57 V (≈ 16)', fn: 'model(12, 1000e-6, 0).mean', value: 12 * Math.SQRT2 - 1.4, tol: 0.01 },
    { name: '12 V, 1000 µF, a vuoto: ripple 0', fn: 'model(12, 1000e-6, 0).ripple', value: 0, tol: 0.001 },
    { name: '12 V, senza C, a vuoto: media ≈ 9,4 V', fn: 'model(12, 0, 0).mean', value: 9.44, tol: 0.03 },
    { name: '12 V, senza C: picco 15,57 V', fn: 'model(12, 0, 0).max', value: 15.57, tol: 0.02 },
    { name: '12 V, 1000 µF, 100 mA: ripple ≈ 0,89 V', fn: 'model(12, 1000e-6, 0.1).ripple', value: 0.893, tol: 0.03 },
    { name: '12 V, 1000 µF, 100 mA: media ≈ 15,1 V', fn: 'model(12, 1000e-6, 0.1).mean', value: 15.14, tol: 0.03 },
    { name: '12 V, 2200 µF, 500 mA: ripple ≈ 1,9 V', fn: 'model(12, 2200e-6, 0.5).ripple', value: 1.91, tol: 0.05 },
    { name: '24 V, 1000 µF, a vuoto: picco 32,5 V', fn: 'model(24, 1000e-6, 0).peak', value: 32.54, tol: 0.02 },
    { name: 'frequenza del ripple 100 Hz', fn: 'model(12, 1000e-6, 0.1).freq', value: 100, tol: 0 },
    { name: 'pagina: a vuoto mostra 15,6 V', fn: `(${setRange('c', 4)}, ${setRange('i', 0)}, ${setRange('v', 12)}, /15,6\\s*V/.test(document.getElementById('big').textContent) && Math.abs(+document.getElementById('big').dataset.volts - model(12, 1000e-6, 0).mean) < 1e-9)`, value: true },
    { name: 'pagina: senza C, 100 mA → ripple mostrato = modello', fn: `(${setRange('c', 0)}, ${setRange('i', 4)}, Math.abs(+document.getElementById('big').dataset.ripple - model(12, 0, 0.1).ripple) < 1e-9)`, value: true },
    // nuovi (punto 14): il ripple della scheda è picco-picco, e lo dice
    { name: 'pagina: ripple scritto in Vpp (0,89 Vpp)', fn: `(${setRange('v', 12)}, ${setRange('c', 4)}, ${setRange('i', 4)}, /ripple 0,89 Vpp a 100 Hz/.test(document.getElementById('numbers').textContent) && /Vpp/.test(document.getElementById('ripple-text').textContent) && /Vpp/.test(document.getElementById('rule').textContent))`, value: true },
    // nuovo (punto 11): quattro coppie, ponte scollegato, condensatori scarichi
    { name: 'riparare: quattro coppie, ponte tolto, condensatori scarichi', fn: "(t => /− → ~/.test(t) && /− → l’altro ~/.test(t) && /~ → \\+/.test(t) && /l’altro ~ → \\+/.test(t) && /tolto dal circuito/.test(t) && /condensatori scarichi/.test(t))(document.querySelector('.repair').textContent)", value: true },
  ],
  'bridge-rectifier-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (a => a.style.visibility === 'hidden' && (document.getElementById('verify').click(), a.style.visibility === ''))(document.getElementById('arrows')))", value: true },
    { name: 'quiz: i diodi non si illuminano, e tornano a farlo dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (ds => ds.length === 4 && ds.every(d => !d.classList.contains('on') && d.querySelector('.halo').style.opacity === '0') && (document.getElementById('verify').click(), ds.some(d => d.classList.contains('on') && Number(d.querySelector('.halo').style.opacity) > 0)))(['d1', 'd2', 'd3', 'd4'].map(id => document.getElementById(id))))", value: true },
    SCOPE_BOX,
    // secondario 12 V~ con 0,5 Ω, fusibile 1 A T, diodi di Shockley, 1000 µF + 0,1 Ω, carico 150 Ω, voltmetro 10 MΩ fra i puntali
    { name: 'sano: secondario 1→3 ≈ 12 V~', fn: "measure(1, 3, 'ok', 'ac')", value: 12, tol: 0.3 },
    { name: 'sano: uscita 4→5 fra 13,5 e 15,5 V⎓', fn: "(v => v > 13.5 && v < 15.5)(measure(4, 5, 'ok', 'dc'))", value: true },
    { name: 'sano: ripple < 0,5 V~ a 100 Hz', fn: "measure(4, 5, 'ok', 'ac') < 0.5 && rippleFreq('ok') === 100", value: true },
    { name: 'sano: fusibile 1→2 quasi zero', fn: "measure(1, 2, 'ok', 'ac')", value: 0, tol: 0.05 },
    { name: 'diodo aperto: ripple 1,6–2,6 volte il sano', fn: "(k => k > 1.6 && k < 2.6)(measure(4, 5, 'd-open', 'ac') / measure(4, 5, 'ok', 'ac'))", value: true },
    { name: 'diodo aperto: ripple a 50 Hz', fn: "rippleFreq('d-open')", value: 50, tol: 0 },
    { name: 'diodo in corto: fusibile saltato, uscita 0', fn: "solve('d-short').fuseBlown && Math.abs(measure(4, 5, 'd-short', 'dc')) < 0.05", value: true },
    { name: 'diodo in corto: fusibile 1→2 ≈ 12 V~, 0 V⎓', fn: "Math.abs(measure(1, 2, 'd-short', 'ac') - 12) < 0.3 && Math.abs(measure(1, 2, 'd-short', 'dc')) < 0.05", value: true },
    { name: 'secco: ripple oltre 5 volte, uscita più bassa', fn: "measure(4, 5, 'c-dry', 'ac') > 5 * measure(4, 5, 'ok', 'ac') && measure(4, 5, 'c-dry', 'dc') < measure(4, 5, 'ok', 'dc') - 1", value: true },
    { name: 'pagina: diodo aperto, 4→5 in V~ mostra measure', fn: "(setFault('d-open'), setProbes(4, 5), setMode('ac'), Math.abs(+document.getElementById('big').dataset.volts - measure(4, 5, 'd-open', 'ac')) < 1e-9 && /0,49\\s*V/.test(document.getElementById('big').textContent))", value: true },
    { name: 'pagina: tabella, frequenza del ripple 50 Hz', fn: "(setFault('d-open'), +document.querySelector('[data-key=fripple]').dataset.volts)", value: 50, tol: 0 },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    // nuovi (punto 10): il voltmetro è nel circuito
    { name: 'D3 in corto: 1→2 in V~ ≈ 11,78 V col voltmetro', fn: "measure(1, 2, 'd-short', 'ac')", value: D3_12, tol: 0.03 },
    { name: 'D3 in corto: senza voltmetro 1→2 sarebbe ≥ 0,1 V più alto', fn: "(xs => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length); })(solve('d-short').samples.map(s => s.v[0] - s.v[1])) - measure(1, 2, 'd-short', 'ac') > 0.1", value: true },
    { name: 'cache: la soluzione dipende dai puntali, non dal verso', fn: "solve('d-short', 1, 2) === solve('d-short', 2, 1) && solve('d-short', 1, 2) !== solve('d-short', 4, 5) && solve('d-short', 1, 2) !== solve('d-short')", value: true },
    { name: 'pagina: D3 in corto, 1→2 in V~ mostra 11,8 V', fn: "(setFault('d-short'), setProbes(1, 2), setMode('ac'), /11,8\\s*V/.test(document.getElementById('big').textContent) && Math.abs(+document.getElementById('big').dataset.volts - measure(1, 2, 'd-short', 'ac')) < 1e-9)", value: true },
    { name: 'dentro: niente più «non cambia niente che si veda»', fn: "!/non cambia niente che si veda/.test(document.body.textContent) && /10 MΩ fra il rosso e il nero/.test(document.querySelector('details').textContent)", value: true },
    // nuovi (punto 1): riquadro, sonda differenziale, avviso del nero fuori massa (massa = punto 5)
    { name: 'oscilloscopio: riquadro vero e sonda differenziale', fn: "!!document.querySelector('.scope .scope-real') && /Con un oscilloscopio vero/.test(document.querySelector('.scope-real').textContent) && /sonda differenziale/.test(document.querySelector('.scope > p').textContent)", value: true },
    { name: 'avviso: nero a massa (5) → nascosto', fn: "(setProbes(4, 5), document.getElementById('scope-ground-warn').hidden && scopeGroundOk())", value: true },
    { name: 'avviso: nero su 3 → visibile, cita il punto 5', fn: "(setProbes(1, 3), !document.getElementById('scope-ground-warn').hidden && /punto 5/.test(document.getElementById('scope-ground-warn').textContent) && !scopeGroundOk())", value: true },
    // nuovi (punti 14 e 11)
    { name: 'ripple: V~ efficaci e multimetro true-RMS dichiarati', fn: "/V~ efficaci/.test(document.querySelector('[data-key=vripple]').textContent) && /true-RMS/.test(document.getElementById('mode-help').textContent) && /Vpp/.test(document.querySelector('.repair').textContent)", value: true },
    { name: 'riparare: quattro coppie, ponte tolto, condensatori scarichi', fn: "(t => /− → ~/.test(t) && /− → l’altro ~/.test(t) && /~ → \\+/.test(t) && /l’altro ~ → \\+/.test(t) && /tolto dal circuito/.test(t) && /condensatori scarichi/.test(t))(document.querySelector('.repair').textContent)", value: true },
    { name: 'giro guidato, sano: 14,7 V su 150 Ω fanno 97,7 mA; ondulazione 0,24 V a 100 Hz', fn: "(setFault('ok'), tour.open(false), tour.show(3), (r => (tour.close(), setMode('dc'), r))((s => s.length === 6 && s[2].amps === '97,7 mA' && s[3].volts === '0,24 V' && s[4].volts === '100 Hz' && /0,24\\s*V/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato: diodo aperto a 50 Hz; diodo in corto col fusibile saltato (11,8 V, picchi di 26,2 A)', fn: "(setFault('d-open'), tour.open(false), (a => (setFault('d-short'), (b => (tour.close(), a && b))((s => s[1].volts === '11,8 V' && s[1].ohms === 'saltato' && s[1].text.includes('26,2 A') && s[2].volts === '0,00 V')(tour.state().steps))))(tour.state().steps[4].volts === '50 Hz'))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 5 && tour.state().steps.every(s => !/47 µF|secco|diodo del ponte non conduce|D1|D3/.test(s.text))))", value: true },
  ],
  'transformer.html': [
    // modello della scheda: 230 V, primario 1150 spire e 180 Ω, secondario 0,5 Ω a 60 spire (R ∝ spire²)
    { name: '230:12, a vuoto: 12 V', fn: 'model(60, Infinity).volts', value: 12, tol: 1e-9 },
    { name: '24 Ω: 12 × 24 ÷ (24 + 0,99) = 11,52 V', fn: 'model(60, 24).volts', value: 12 * 24 / (24 + 0.5 + 180 * (60 / 1150) ** 2), tol: 1e-9 },
    { name: '120 spire, a vuoto: 24 V', fn: 'model(120, Infinity).open', value: 24, tol: 1e-9 },
    { name: '1150 spire: uno a uno, 230 V', fn: 'model(1150, Infinity).volts', value: 230, tol: 1e-9 },
    { name: 'primario = secondario × spire: 25 mA', fn: 'model(60, 24).ip', value: 0.02505, tol: 0.0002 },
    { name: 'potenza: entra = esce + rame', fn: '(m => Math.abs(m.pin - m.pout - m.loss))(model(60, 24))', value: 0, tol: 1e-9 },
    { name: 'pagina: 60 spire, 24 Ω mostra 11,5 V', fn: `(${setRange('ns', 3)}, ${setRange('rl', 4)}, /11,5\\s*V/.test(document.getElementById('big').textContent) && Math.abs(+document.getElementById('big').dataset.volts - model(60, 24).volts) < 1e-9)`, value: true },
    { name: 'pagina: a vuoto mostra 12,0 V', fn: `(${setRange('ns', 3)}, ${setRange('rl', 0)}, /12,0\\s*V/.test(document.getElementById('big').textContent))`, value: true },
    { name: 'pagina: più spire, più tratti disegnati', fn: `(${setRange('ns', 3)}, +document.getElementById('sec-coil').dataset.turns) < (${setRange('ns', 6)}, +document.getElementById('sec-coil').dataset.turns)`, value: true },
    // NUOVI (punto 2): oltre 50 V~ a vuoto cambia l'avviso; 240 spire = 230 × 240 ÷ 1150 = 48 V, 575 spire = 115 V
    { name: 'pagina: 240 spire (48 V), avviso normale', fn: `(${setRange('ns', 6)}, ${setRange('rl', 0)}, document.getElementById('measure-note').dataset.danger === '0' && !document.getElementById('measure-note').classList.contains('danger') && /Si misura qui/.test(document.getElementById('measure-note').textContent))`, value: true },
    { name: 'pagina: 575 spire (115 V), tensione pericolosa', fn: `(${setRange('ns', 7)}, ${setRange('rl', 4)}, document.getElementById('measure-note').dataset.danger === '1' && document.getElementById('big').classList.contains('danger') && /pericolosa anche se isolata/.test(document.getElementById('measure-note').textContent) && /non da questi volt/.test(document.getElementById('measure-note').textContent) && !/Si misura qui/.test(document.getElementById('measure-note').textContent))`, value: true },
    { name: 'pagina: 1150 spire (230 V), tensione pericolosa', fn: `(${setRange('ns', 8)}, document.getElementById('measure-note').dataset.danger === '1')`, value: true },
    { name: 'soglia: 240 spire sotto 50 V, 575 sopra', fn: 'model(240, Infinity).open < 50 && model(575, Infinity).open > 50', value: true },
  ],
  'transformer-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (a => a.style.visibility === 'hidden' && (document.getElementById('verify').click(), a.style.visibility === ''))(document.getElementById('arrows')))", value: true },
    { name: 'quiz: niente temperatura né nucleo arrossato, il ronzio resta; tornano dopo «Verifica»', fn: "(Math.random = () => 4.5/5, document.getElementById('quiz').click(), !/°C/.test(document.getElementById('touch').textContent) && /ronza forte/.test(document.getElementById('touch').textContent) && document.getElementById('core-heat').style.opacity === '0' && (document.getElementById('verify').click(), /132 °C/.test(document.getElementById('touch').textContent) && +document.getElementById('core-heat').style.opacity > 0))", value: true },
    // 230 V; primario 1150 spire, 220 Ω; secondario 65 spire, 0,9 Ω; carico 24 Ω; voltmetro 10 MΩ
    { name: 'sano: secondario a vuoto ≈ 12,9 V~', fn: "measure(3, 4, 'ok', 'ac', false)", value: 230 * 65 / 1150, tol: 0.06 },
    { name: 'sano: sotto carico ≈ 12,1 V~ (0,5 A)', fn: "measure(3, 4, 'ok', 'ac', true)", value: 12.14, tol: 0.05 },
    { name: 'sano: in V⎓ sull’alternata 0', fn: "measure(3, 4, 'ok', 'dc')", value: 0, tol: 1e-6 },
    { name: 'sano: Ω primario 220, secondario 0,90', fn: "Math.abs(ohms(1, 2, 'ok') - 220) < 0.01 && Math.abs(ohms(3, 4, 'ok') - 0.9) < 0.001", value: true },
    { name: 'sano: fra primario e secondario OL', fn: "ohms(1, 3, 'ok') === Infinity", value: true },
    // Punto 25 (seconda revisione): OL del tester è un primo controllo, non una prova dell'isolamento; 12–13 V non è «sano».
    { name: 'OL fra gli avvolgimenti: primo controllo, serve la prova d’isolamento', fn: "(t => /primo controllo/.test(t) && /Non dimostra che l.isolamento sia sicuro/.test(t) && /megaohmmetro/.test(t))(document.getElementById('insulation-note').textContent) && !/OL: è l.isolamento/.test(document.body.textContent) && !/il trasformatore è sano, cerca dopo/.test(document.body.textContent)", value: true },
    { name: 'primario aperto: secondario 0 V, primario OL', fn: "measure(3, 4, 'p-open') < 0.01 && ohms(1, 2, 'p-open') === Infinity && Math.abs(ohms(3, 4, 'p-open') - 0.9) < 0.001", value: true },
    { name: 'secondario aperto: 0 V ai piedini, Ω OL', fn: "measure(3, 4, 's-open') < 0.01 && ohms(3, 4, 's-open') === Infinity", value: true },
    // Revisione dei guasti (2026-12-05): col carico acceso l'ohmmetro fra 3 e 4 vede il carico (24 + 0,02 + 0,01 Ω), non OL; la spiegazione lo dice.
    { name: 'secondario aperto: Ω col carico acceso = 24,03 Ω, e la spiegazione lo dice', fn: "(setFault('s-open'), Math.abs(ohms(3, 4, 's-open', true) - 24.03) < 0.001 && /a carico spento/.test(document.getElementById('fault-explanation').textContent) && /24 Ω del carico/.test(document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'saldatura rotta: piedini a vuoto, carico 0, diga 4→6', fn: "Math.abs(measure(3, 4, 'joint-open') - measure(3, 4, 'ok', 'ac', false)) < 0.01 && measure(5, 6, 'joint-open') < 0.01 && Math.abs(measure(4, 6, 'joint-open') - measure(3, 4, 'joint-open')) < 0.01", value: true },
    { name: 'spire in corto: almeno 0,8 V in meno, oltre 100 °C', fn: "measure(3, 4, 'ok') - measure(3, 4, 'turns-short') > 0.8 && heat('turns-short').celsius > 100 && heat('ok').celsius < 50", value: true },
    { name: 'spire in corto: l’ohmmetro quasi non le vede (< 10 %)', fn: "(r => r > 0.9 * 0.9 && r < 0.9)(ohms(3, 4, 'turns-short'))", value: true },
    { name: 'rete: con la spina inserita non si misura', fn: "(() => { try { measure(1, 2, 'ok', 'ac'); return false; } catch (e) { return true; } })()", value: true },
    { name: 'pagina: saldatura rotta, 4→6 in V~ mostra measure', fn: "(setFault('joint-open'), setMode('ac'), setProbes(4, 6), Math.abs(+document.getElementById('big').dataset.volts - measure(4, 6, 'joint-open')) < 1e-9 && /12,9\\s*V/.test(document.getElementById('big').textContent))", value: true },
    { name: 'pagina: Ω con la spina inserita è bloccato', fn: "(setPlug(true), setMode('ohm'), document.getElementById('big').dataset.blocked === 'plug')", value: true },
    { name: 'pagina: tabella, primario aperto OL', fn: "(setFault('p-open'), document.querySelector('[data-key=rp]').dataset.ohms === 'Infinity')", value: true },
    { name: 'pagina: tabella, calore delle spire in corto = heat()', fn: "(setFault('turns-short'), Math.abs(+document.querySelector('[data-key=heat]').dataset.watts - heat('turns-short').watts) < 1e-9)", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    // NUOVI (punto 1): la massa della pagina è il piedino 4; col nero altrove compare l'avviso
    { name: 'oscilloscopio: nero sul 4 (massa), niente avviso', fn: "(setProbes(3, 4), window.SCOPE_GROUND === 4 && document.getElementById('scope-ground-warn').hidden)", value: true },
    { name: 'oscilloscopio: nero sul 6, avviso della massa', fn: "(setProbes(4, 6), !document.getElementById('scope-ground-warn').hidden && /non è sulla massa \\(punto 4\\)/.test(document.getElementById('scope-ground-warn').textContent))", value: true },
    // SOSTITUISCE «riquadro della sonda vera e sonda differenziale» (contava solo quattro voci): punto 31 della seconda revisione
    SCOPE_BOX,
    // NUOVI (punto 3): temperatura in gradi, misurata col termometro; niente mano
    { name: 'temperatura: 25 °C + 10 °C/W, sano', fn: "heat('ok').celsius - 10 * heat('ok').watts", value: 25, tol: 1e-9 },
    { name: 'pagina: calore in gradi e col termometro, senza «mano»', fn: "(setFault('turns-short'), (t => /°C/.test(t) && /termometro/.test(t) && !/ci tieni|la mano/.test(t))(document.getElementById('touch').textContent))", value: true },
    { name: 'giro guidato, sano: 12,1 V col carico, 12,9 a vuoto, 505 mA nel carico, primario 220 Ω a spina staccata', fn: "(setFault('ok'), tour.open(false), tour.show(4), (r => (tour.close(), setPlug(true), setLoad(true), setMode('ac'), setProbes(3, 4), r))((s => s.length === 9 && s[0].volts === '12,1 V' && s[1].volts === '12,9 V' && s[2].amps === '505 mA' && s[4].ohms === '220 Ω' && /220\\s*Ω/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato, saldatura rotta: 12,9 V sulla saldatura; spire in corto: 0,85 Ω e 132 °C', fn: "(setFault('joint-open'), tour.open(false), (a => (setFault('turns-short'), (b => (tour.close(), a && b))((s => s[5].ohms === '0,85 Ω' && s[7].ohms === '132 °C')(tour.state().steps))))((s => s[3].volts === '12,9 V' && s[3].ohms === 'rotta')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 7 && tour.state().steps.every(s => !/è interrotto|saldatura è rotta|spire in corto|si toccano/.test(s.text))))", value: true },
  ],
  'zener.html': [
    // modello della scheda: zener 5,1 V a 20 mA, ginocchio morbido (NVT 0,05 V, I0 0,5 mA); carico = 5,1 V ÷ corrente scelta
    { name: '12 V, 220 Ω, 10 mA: uscita ≈ 5,10 V', fn: 'model(12, 220, 0.01).vout', value: 5.103, tol: 0.01 },
    { name: '12 V, 220 Ω, 10 mA: zener ≈ 21 mA', fn: 'model(12, 220, 0.01).iz', value: 0.02134, tol: 0.0005 },
    { name: 'sotto la soglia: 3 V entrano, 3 V escono, zener 0', fn: 'model(3, 220, 0).vout', value: 3.0, tol: 0.001 },
    { name: '15 V, 47 Ω, a vuoto: ≈ 1,09 W, oltre 0,5', fn: 'model(15, 47, 0).pz > 1 && model(15, 47, 0).hot', value: true },
    { name: '1 kΩ, carico 10 mA: lo zener si spegne, ≈ 4,05 V', fn: 'model(12, 1000, 0.01).vout', value: 12 * 510 / 1510, tol: 0.005 },
    { name: 'l’uscita quasi non si muove: 8 → 15 V meno di 0,15 V', fn: 'model(15, 220, 0).vout - model(8, 220, 0).vout < 0.15 && model(8, 220, 0).iz > 0.005', value: true },
    { name: 'pagina: 12 V, 220 Ω, 10 mA mostra 5,10 V', fn: `(${setRange('v', 12)}, ${setRange('r', 3)}, ${setRange('i', 2)}, /5,10\\s*V/.test(document.getElementById('big').textContent) && Math.abs(+document.getElementById('big').dataset.volts - model(12, 220, 0.01).vout) < 1e-9)`, value: true },
    { name: 'pagina: 15 V, 47 Ω → avviso di potenza', fn: `(${setRange('v', 15)}, ${setRange('r', 0)}, ${setRange('i', 0)}, !document.getElementById('warn').hidden && document.getElementById('big').dataset.hot === '1' && Math.abs(+document.getElementById('big').dataset.pz - model(15, 47, 0).pz) < 1e-9)`, value: true },
    // NUOVO (punto 3)
    { name: 'testo: niente «scotta», temperatura col termometro', fn: "!/scotta/.test(document.body.textContent) && /termometro/.test(document.body.textContent)", value: true },
  ],
  'zener-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (a => a.style.visibility === 'hidden' && (document.getElementById('verify').click(), a.style.visibility === ''))(document.getElementById('arrows')))", value: true },
    { name: 'quiz: il pannello della potenza tace, e torna dopo «Verifica»', fn: "(Math.random = () => 5.5/6, document.getElementById('quiz').click(), ['heat-r', 'heat-z'].every(id => document.getElementById(id + '-text').textContent === 'da misurare' && !document.getElementById(id).classList.contains('over') && document.getElementById(id).querySelector('.heat-bar i').style.width === '0%') && (document.getElementById('verify').click(), /oltre il limite/.test(document.getElementById('heat-r-text').textContent) && document.getElementById('heat-r').classList.contains('over')))", value: true },
    // Punti 29 e 30: zero non è solo zener in corto; la potenza dal conto. r-small: (V2−V3)/47 − V3/1000, per V3:
    // 6,80 / 47 = 0,1447 A; 5,20 / 1000 = 0,0052 A; 0,1395 × 5,20 = 0,725 W (il modello dà pz = 0,725).
    { name: 'riparare: zero ha tre cause; potenza dal conto, termometro solo conferma', fn: "(t => /zener in corto/.test(t) && /resistenza aperta/.test(t) && /carico in corto/.test(t))(document.getElementById('zero-causes').textContent) && (t => /Fai il conto/.test(t) && /0,73 W/.test(t) && /conferma/.test(t))(document.getElementById('power-check').textContent) && !/oltre il limite \\(al banco: molto più caldo/.test(document.body.textContent)", value: true },
    { name: 'r-small: il conto della procedura dà la potenza dello zener ≈ 0,725 W', fn: "(v23 => (v3 => (v23 / 47 - v3 / 1000) * v3)(measure(3, 4, 'r-small')))(measure(2, 3, 'r-small'))", value: 0.725, tol: 0.01 },
    // 12 V, 220 Ω, zener 5,1 V (a 20 mA), carico 1 kΩ; conti a mano: 31 mA nella R, 5 al carico, 26 allo zener
    { name: 'sano: uscita 3→4 ≈ 5,11 V', fn: "measure(3, 4, 'ok', true)", value: 5.11, tol: 0.03 },
    { name: 'sano: resistenza 2→3 ≈ 6,89 V', fn: "measure(2, 3, 'ok', true)", value: 6.89, tol: 0.03 },
    { name: 'zener aperto: partitore 12 × 1000 ÷ 1220', fn: "measure(3, 4, 'z-open', true)", value: 12 * 1000 / 1220, tol: 0.01 },
    { name: 'zener in corto: uscita 0, R prende 12 V', fn: "Math.abs(measure(3, 4, 'z-short', true)) < 0.01 && Math.abs(measure(2, 3, 'z-short', true) - 12) < 0.01", value: true },
    // SOSTITUISCE 'zener in corto: R 0,65 W, scotta' (stesso conto, nuovo nome): 144 ÷ 220 = 0,65 W
    { name: 'zener in corto: R 0,65 W, oltre il limite', fn: "solve('z-short', true).pr", value: 144 / 220, tol: 0.005 },
    { name: 'zener girato: ≈ 0,76 V per diritto', fn: "measure(3, 4, 'z-reversed', true)", value: 0.756, tol: 0.03 },
    { name: 'R 2,2 kΩ: zener spento, 12 × 1000 ÷ 3200', fn: "measure(3, 4, 'r-big', true)", value: 3.75, tol: 0.01 },
    // SOSTITUISCE 'R 47 Ω: uscita quasi giusta, zener ≈ 0,73 W' (feel(...) === 'scotta' / 'tiepida'):
    // R 47 Ω: (12 − 5,2) ÷ 47 ≈ 145 mA, 140 al zener × 5,2 V ≈ 0,73 W > 0,5 W; sano: 26 mA × 5,11 V ≈ 0,13 W = 27 % → «fino al 60 %»
    { name: 'R 47 Ω: uscita quasi giusta, zener oltre il limite', fn: "Math.abs(measure(3, 4, 'r-small', true) - 5.2) < 0.05 && loadLevel(solve('r-small', true).pz) === 'over' && loadLevel(solve('ok', true).pz) === 'mid' && LOAD_LABELS.over === 'oltre il limite'", value: true },
    { name: 'fasce: 15 % e 60 % del ½ W', fn: "loadLevel(0.074) === 'low' && loadLevel(0.076) === 'mid' && loadLevel(0.299) === 'mid' && loadLevel(0.301) === 'near' && loadLevel(0.499) === 'near' && loadLevel(0.501) === 'over'", value: true },
    { name: 'interruttore aperto: 12 V sull’interruttore', fn: "measure(1, 2, 'ok', false)", value: 12, tol: 0.01 },
    { name: 'pagina: zener aperto, puntali 3→4 mostra 9,84 V', fn: "(setSwitch(true), setFault('z-open'), setProbes(3, 4), /9,84\\s*V/.test(document.getElementById('big').textContent) && Math.abs(+document.getElementById('big').dataset.volts - measure(3, 4, 'z-open', true)) < 1e-9)", value: true },
    { name: 'pagina: tabella, zener in corto, resistenza 12 V', fn: "(setFault('z-short'), +document.querySelector('[data-key=vr]').dataset.volts)", value: 12, tol: 0.01 },
    // SOSTITUISCE 'pagina: il dito, R 47 Ω, resistenza scotta' (data-feel → data-load): R 47 Ω, (12 − 5,2)² ÷ 47 ≈ 0,98 W
    { name: 'pagina: potenza, R 47 Ω, resistenza oltre il limite', fn: "(setFault('r-small'), document.getElementById('heat-r').dataset.load === 'over' && document.getElementById('heat-r').classList.contains('over') && /oltre il limite/.test(document.getElementById('heat-r-text').textContent) && Math.abs(+document.getElementById('heat-r').dataset.watts - solve('r-small', true).pr) < 1e-9)", value: true },
    { name: 'testo: niente dito, titolo sulla potenza, termometro', fn: "!/dito|scotta/.test(document.body.textContent) && document.getElementById('heat-title').textContent === 'Potenza rispetto al limite' && /termometro/.test(document.body.textContent)", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    { name: 'giro guidato, sano: 31,3 mA dalla resistenza, 5,11 al carico e 26,2 nello zener; 0,22 W e 0,13 W', fn: "(setFault('ok'), setSwitch(true), tour.open(false), tour.show(4), (r => (tour.close(), r))((s => s.length === 7 && s[2].amps === '31,3 mA' && s[4].amps === '5,11 mA' && s[3].amps === '26,2 mA' && s[5].amps === '0,22 W' && s[5].ohms === '0,13 W')(tour.state().steps)))", value: true },
    { name: 'giro guidato, resistenza da 47 Ω: uscita quasi giusta ma 0,98 W e 0,73 W, oltre il limite tutti e due', fn: "(setFault('r-small'), tour.open(false), (r => (tour.close(), r))((s => s[3].volts === '5,20 V' && s[5].amps === '0,98 W' && s[5].ohms === '0,73 W' && s[5].text.includes('oltre il limite tutti e due'))(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 5 && tour.state().steps.every(s => !/è aperto e|è un filo verso|montato al contrario|2,2 kΩ|47 Ω/.test(s.text))))", value: true },
  ],
  'regulator-7805.html': [
    // modello della scheda: 5 V fissi, caduta minima 2 V, calore = (Vin − Vout) × I, 65 °C/W senza aletta, 16 con;
    // il 7805 di queste pagine si spegne a 150 °C e riparte a 130 °C; «serve l’aletta» oltre 100 °C
    { name: '12 V, 100 mA: 0,70 W', fn: 'model(12, 0.1).watts', value: 0.7, tol: 1e-9 },
    { name: '12 V, 100 mA: uscita 5 V, chip 70,5 °C', fn: 'model(12, 0.1).vout === 5 && Math.abs(model(12, 0.1).tj - 70.5) < 1e-9', value: true },
    { name: '6 V: dropout, uscita 4 V', fn: "model(6, 0.1).vout === 4 && model(6, 0.1).state === 'dropout'", value: true },
    { name: '7 V: ancora 5 V, caduta 2 V', fn: 'model(7, 0.5).vout', value: 5, tol: 1e-9 },
    { name: '9 V, 300 mA: 1,2 W, serve l’aletta (103 °C)', fn: "model(9, 0.3).state === 'hot' && Math.abs(model(9, 0.3).tj - 103) < 1e-9", value: true },
    { name: '12 V, 500 mA senza aletta: limite termico', fn: "model(12, 0.5).state === 'thermal' && Math.abs(model(12, 0.5).watts - 3.5) < 1e-9", value: true },
    { name: '12 V, 500 mA con aletta: 81 °C', fn: 'model(12, 0.5, true).tj', value: 81, tol: 1e-9 },
    // sostituisce «senza aletta regge 1,54 W» (era (125 − 25) ÷ 65)
    { name: 'senza aletta regge 1,92 W = (150 − 25) ÷ 65', fn: 'model(12, 0.1).pmax', value: 125 / 65, tol: 1e-9 },
    // nuovi (punto 15)
    { name: '12 V, 250 mA: 138,75 °C, serve l’aletta ma non si spegne', fn: "model(12, 0.25).state === 'hot' && Math.abs(model(12, 0.25).tj - 138.75) < 1e-9", value: true },
    { name: '12 V, 300 mA: 161,5 °C, oltre 150 → limite termico', fn: "model(12, 0.3).state === 'thermal' && Math.abs(model(12, 0.3).tj - 161.5) < 1e-9", value: true },
    { name: '12 V, 500 mA: ciclo 130–150, acceso 3,56 s, spento 3,49 s', fn: `Math.abs(model(12, 0.5).tOn - ${CARD.tOn}) < 1e-6 && Math.abs(model(12, 0.5).tOff - ${CARD.tOff}) < 1e-6`, value: true },
    { name: '12 V, 500 mA: media del ciclo ≈ 140 °C', fn: 'model(12, 0.5).tmean', value: CARD.tmean, tol: 1e-6 },
    { name: 'pagina: 12 V, 100 mA mostra 0,70 W', fn: `(${setRange('v', 12)}, ${setRange('i', 0.1)}, /0,70\\s*W/.test(document.getElementById('big').textContent) && Math.abs(+document.getElementById('big').dataset.watts - model(12, 0.1).watts) < 1e-9)`, value: true },
    { name: 'pagina: 6 V, uscita 4,00 V mostrata', fn: `(${setRange('v', 6)}, ${setRange('i', 0.1)}, +document.getElementById('big').dataset.vout === 4 && /4,00\\s*V/.test(document.getElementById('numbers').textContent) && document.getElementById('big').dataset.state === 'dropout')`, value: true },
    { name: 'pagina: aletta, 12 V, 500 mA → stato ok', fn: `(${setRange('v', 12)}, ${setRange('i', 0.5)}, setSink(true), document.getElementById('big').dataset.state === 'ok' && /3,50\\s*W/.test(document.getElementById('big').textContent))`, value: true },
    { name: 'pagina: 12 V, 500 mA senza aletta → 130–150 °C, media 140, regge 1,92 W', fn: `(${setRange('v', 12)}, ${setRange('i', 0.5)}, setSink(false), /fra 130 e 150 °C \\(in media 140 °C\\)/.test(document.getElementById('numbers').textContent) && /150 °C/.test(document.getElementById('rule').textContent) && /130 °C/.test(document.getElementById('rule').textContent) && /1,92\\s*W/.test(document.getElementById('rule').textContent))`, value: true },
    { name: 'pagina: termometro fino a 175 °C, segno «si spegne» a 150', fn: "/175 °C/.test(document.getElementById('tick-labels').textContent) && Math.abs(parseFloat(document.getElementById('limit-line').getAttribute('d').slice(1)) - (30 + 125 / 150 * 272)) < 0.01", value: true },
    { name: 'pagina: «il 7805 di queste pagine» 150/130, datasheet', fn: "(t => /Il 7805 di queste pagine/.test(t) && /150 °C/.test(t) && /130 °C/.test(t) && /datasheet/.test(t))(document.querySelector('.result').textContent)", value: true },
    { name: 'pagina: niente dito, si misura (12 V, 250 mA)', fn: `(${setRange('v', 12)}, ${setRange('i', 0.25)}, setSink(false), !/oltre 60 °C|ci tieni il dito/.test(document.body.textContent) && /termometro a contatto/.test(document.getElementById('rule').textContent) && /spento e raffreddato/.test(document.querySelector('.repair').textContent))`, value: true },
  ],
  'regulator-7805-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (a => a.style.visibility === 'hidden' && (document.getElementById('verify').click(), a.style.visibility === ''))(document.getElementById('arrows')))", value: true },
    { name: 'quiz: aletta a temperatura ambiente, niente gradi né perché del salto, e tornano dopo «Verifica»', fn: "(Math.random = () => 3.5/5, document.getElementById('quiz').click(), (fill => document.getElementById('temp-label').hasAttribute('hidden') && [...document.getElementById('heat').children].every(w => w.style.opacity === '0') && !/7805/.test(document.getElementById('jump-note').textContent) && /salta/.test(document.getElementById('jump-note').textContent) && (document.getElementById('verify').click(), !document.getElementById('temp-label').hasAttribute('hidden') && document.getElementById('tab').style.fill !== fill && /7805 è acceso/.test(document.getElementById('jump-note').textContent)))(document.getElementById('tab').style.fill))", value: true },
    SCOPE_BOX,
    // 12 V con 2 Ω interni, 7805 (5 V, caduta 2 V, 1,6 A, 5 mA di riposo), carico 50 Ω;
    // il 7805 di queste pagine: 65 °C/W, si spegne a 150 °C e riparte a 130 °C, costante di tempo 20 s
    { name: 'sano: uscita 3→4 ≈ 5,00 V', fn: "measure(3, 4, 'ok')", value: 5.0, tol: 0.005 },
    { name: 'sano: ingresso 1→4 = 12 − 2 × 105 mA', fn: "measure(1, 4, 'ok')", value: 12 - 2 * 0.105, tol: 0.003 },
    { name: 'sano: massa 2→4 zero', fn: "measure(2, 4, 'ok')", value: 0, tol: 0.001 },
    { name: 'sano: 0,74 W, circa 73 °C', fn: "Math.abs(solve('ok').watts - 0.738) < 0.005 && Math.abs(temperature('ok') - 73) < 0.5", value: true },
    { name: 'aperto: ingresso 12 V, uscita 0', fn: "Math.abs(measure(1, 4, 'reg-open') - 12) < 0.001 && Math.abs(measure(3, 4, 'reg-open')) < 0.001", value: true },
    { name: 'ingresso 6 V: uscita ≈ 3,84 V (Vin − 2)', fn: "measure(3, 4, 'vin-low')", value: 3.99 / 1.04, tol: 0.005 },
    { name: 'ingresso 6 V: caduta 2 V', fn: "measure(1, 3, 'vin-low')", value: 2.0, tol: 0.01 },
    { name: 'corto: 1,6 A, ingresso crolla a 8,79 V', fn: "Math.abs(solve('out-short').on.pass - 1.6) < 0.001 && Math.abs(solve('out-short').on.v[0] - 8.79) < 0.01", value: true },
    // sostituisce «corto: limite termico, media a 125 °C»
    { name: 'corto: limite termico, ciclo 130–150 °C, media ≈ 139,7 °C', fn: `solve('out-short').thermal && Math.abs(temperature('out-short') - ${SHORT.temp}) < 0.05 && Math.abs(solve('out-short').duty - ${SHORT.duty}) < 1e-3`, value: true },
    { name: 'condensatori mancanti: multimetro quasi giusto', fn: "(v => v > 4.9 && v < 5)(measure(3, 4, 'caps-missing'))", value: true },
    { name: 'condensatori mancanti: 0,76 Vpp a 280 kHz', fn: "Math.abs(scope(3, 4, 'caps-missing').pp - 0.765) < 0.01 && scope(3, 4, 'caps-missing').freq === 280e3 && scope(3, 4, 'ok').pp === 0", value: true },
    { name: 'pagina: aperto, puntali 1→3 mostra 12,0 V', fn: "(setFault('reg-open'), setProbes(1, 3), /12,0\\s*V/.test(document.getElementById('big').textContent) && Math.abs(+document.getElementById('big').dataset.volts - measure(1, 3, 'reg-open')) < 1e-9)", value: true },
    { name: 'pagina: tabella, uscita con 6 V', fn: "(setFault('vin-low'), Math.abs(+document.querySelector('[data-key=vout]').dataset.volts - measure(3, 4, 'vin-low')) < 1e-9 && document.querySelector('[data-key=vout]').classList.contains('evidence'))", value: true },
    { name: 'pagina: oscilloscopio sul guasto che oscilla', fn: "(setFault('caps-missing'), setProbes(3, 4), /0,76\\s*V/.test(document.getElementById('pp').textContent) && +document.getElementById('freq').dataset.hz === 280000)", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    // nuovi (punto 8): stessa evoluzione nel tempo per multimetro e oscilloscopio
    { name: 'corto: multimetro 1→4 = media pesata sul ciclo ≈ 11,60 V', fn: "measure(1, 4, 'out-short')", value: SHORT.vin, tol: 0.005 },
    { name: 'corto: scala lenta, media = multimetro entro 0,02 V (1→4 e 3→4)', fn: "[0, 10, 20].every(t0 => Math.abs(scope(1, 4, 'out-short', 'slow', t0).mean - measure(1, 4, 'out-short')) <= 0.02 && Math.abs(scope(3, 4, 'out-short', 'slow', t0).mean - measure(3, 4, 'out-short')) <= 0.02)", value: true },
    { name: 'corto: scala lenta vede il ciclo, 3,20 Vpp, un giro ogni 4,1 s', fn: `Math.abs(scope(1, 4, 'out-short', 'slow', 0).pp - ${SHORT.v1off - SHORT.v1on}) < 0.005 && Math.abs(1 / scope(1, 4, 'out-short', 'slow', 0).freq - ${SHORT.period}) < 0.01`, value: true },
    { name: 'corto: scala veloce allo stesso istante (t=0 acceso 8,79 V, t=2 s spento 11,99 V)', fn: `Math.abs(scope(1, 4, 'out-short', 'fast', 0).mean - ${SHORT.v1on}) < 0.005 && Math.abs(scope(1, 4, 'out-short', 'fast', 2).mean - ${SHORT.v1off}) < 0.005 && scope(1, 4, 'out-short', 'fast', 2).pp === 0`, value: true },
    { name: 'pagina: corto, scala lenta, media mostrata = multimetro', fn: "(setFault('out-short'), setScale('slow'), setProbes(1, 4), Math.abs(+document.getElementById('scope-avg').dataset.volts - +document.getElementById('big').dataset.volts) <= 0.02 && /11,6\\s*V/.test(document.getElementById('scope-avg').textContent) && /11,6\\s*V/.test(document.getElementById('big').textContent) && document.getElementById('scope-svg').dataset.scale === 'slow')", value: true },
    // Punto 33 (seconda revisione): con «Riduci movimento» il tempo va avanti a scatti; la scala veloce mostra
    // prima il 7805 acceso (80 mV) poi spento: il giro dura SHORT.period ≈ 4,1 s, si guarda per 5,5 s.
    { name: 'movimento ridotto: corto, il tempo va avanti e la scala veloce vede acceso e spento', reducedMotion: 'reduce', fn: "new Promise(res => { setFault('out-short'); setScale('fast'); setProbes(3, 4); const c0 = motionState().clock, keys = new Set(), temps = new Set(); const id = setInterval(() => { const m = motionState(); keys.add(m.drawn); temps.add(document.getElementById('temp-label').textContent); }, 50); setTimeout(() => { clearInterval(id); const m = motionState(); res(m.reduced && m.clock - c0 > 4.5 && keys.has('ftrue') && keys.has('ffalse') && temps.size > 3); }, 5500); })", value: true },
    { name: 'pagina: corto, il danger dice 150 e 130 °C', fn: "(setFault('out-short'), /150 °C/.test(document.getElementById('danger').textContent) && /130 °C/.test(document.getElementById('danger').textContent) && !/125 °C/.test(document.body.textContent))", value: true },
    // nuovi (punto 1): massa = punto 4 (e il piedino 2, stesso filo)
    { name: 'oscilloscopio: riquadro vero e sonda differenziale', fn: "!!document.querySelector('.scope .scope-real') && /Con un oscilloscopio vero/.test(document.querySelector('.scope-real').textContent) && /sonda differenziale/.test(document.querySelector('.scope > p').textContent)", value: true },
    { name: 'avviso: nero su 4 o su 2 → nascosto', fn: "(setProbes(3, 4), document.getElementById('scope-ground-warn').hidden) && (setProbes(3, 2), document.getElementById('scope-ground-warn').hidden && scopeGroundOk())", value: true },
    { name: 'avviso: nero su 1 → visibile, cita il punto 4', fn: "(setProbes(3, 1), !document.getElementById('scope-ground-warn').hidden && /punto 4/.test(document.getElementById('scope-ground-warn').textContent) && !scopeGroundOk())", value: true },
    // nuovi (punti 7 e 12)
    { name: 'oscillazione: un caso, numeri illustrativi', fn: "(setFault('caps-missing'), /Non succede sempre/.test(document.getElementById('fault-explanation').textContent) && /illustrativi/.test(document.getElementById('fault-explanation').textContent) && /illustrative/.test(document.querySelector('details').textContent) && /può/.test(document.querySelector('.repair').textContent))", value: true },
    // SOSTITUISCE «riparare: carico sospetto, ingresso sotto carico, carico noto 50 Ω» (accettava «il colpevole è il carico»):
    // punto 29. Il carico noto deve chiedere la corrente dell'apparecchio: 5 V / 50 Ω = 100 mA, 5 V / 10 Ω = 500 mA (2,5 W).
    { name: 'riparare: carico noto alla stessa corrente, ingresso sotto carico, niente «il colpevole è il carico»', fn: "(t => /primo sospetto/.test(t) && /col carico attaccato/.test(t) && /stessa corrente/.test(t) && /100 mA: 50 Ω/.test(t) && /500 mA, 10 Ω/.test(t) && !/il colpevole è il carico/.test(t))(document.querySelector('.repair').textContent.replace(/\\s+/g, ' '))", value: true },
    // Revisione dei guasti (2026-12-05): nel corto l'uscita fa 1,6 A × 0,05 Ω = 0,08 V a chip acceso e 0 a chip spento:
    // l'oscilloscopio lento mostra 0,08 Vpp e la tabella deve dirlo. Un multimetro vero non mostra mai la media (11,6 V):
    // salta fra 12 − 2 × 0,005 = 11,99 V e 12 − 2 × 1,605 = 8,79 V, e la spiegazione lo dice.
    { name: 'corto: tabella, picco-picco d’uscita 0,08 V come l’oscilloscopio lento', fn: "(setFault('out-short'), +document.querySelector('[data-key=vpp]').children[1].textContent.replace(',', '.').replace(/[^0-9.]/g, ''))", value: SHORT.v3on, tol: 0.006 },
    { name: 'oscillazione e sano: tabella, picco-picco invariato (0,76 V e 0)', fn: "(setFault('caps-missing'), /0,76/.test(document.querySelector('[data-key=vpp]').children[1].textContent) && (setFault('ok'), /^0,00/.test(document.querySelector('[data-key=vpp]').children[1].textContent)))", value: true },
    { name: 'corto: la spiegazione dice che il multimetro vero salta fra 12,0 e 8,79 V', fn: "(setFault('out-short'), (t => /mostra la media del giro, 11,6 V/.test(t) && /salta fra 12,0 V a chip spento e 8,79 V a chip acceso/.test(t) && !/legge la media e i numeri saltano/.test(t))(document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'giro guidato, sano: 6,79 V × 100 mA fanno 0,74 W e 73 °C', fn: "(setFault('ok'), tour.open(false), tour.show(2), (r => (tour.close(), r))((s => s.length === 7 && s[2].volts === '6,79 V' && s[4].volts === '0,74 W' && s[4].ohms === '73 °C' && /6,79\\s*V/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato: uscita in corto, 14 W e protezione a scatti; senza condensatori 0,76 V a 280 kHz', fn: "(setFault('out-short'), tour.open(false), (a => (setFault('caps-missing'), (b => (tour.close(), a && b))((s => s[5].volts === '0,76 V' && s[5].ohms === '280 kHz')(tour.state().steps))))((s => s[4].volts === '14 W' && s[4].ohms === '130…150 °C' && s[1].ohms === '0,05 Ω')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 5 && tour.state().steps.every(s => !/interrotto dentro|carico è in corto|dà 6 V|oscilla|condensatori vicino/.test(s.text))))", value: true },
  ],
  'fuse.html': [
    // filo = serbatoio di calore: va verso (I / 1,6 In)² con τ = 0,2 s (F) o 2,3 s (T), fonde a 1
    { name: 'F a 10×: 5,2 ms', fn: "tripTime('F', 10)", value: -0.2 * Math.log(1 - (1.6 / 10) ** 2), tol: 1e-4 },
    { name: 'T a 10×: 60 ms', fn: "tripTime('T', 10)", value: -2.3 * Math.log(1 - (1.6 / 10) ** 2), tol: 5e-4 },
    { name: 'F a 2×: 0,20 s', fn: "tripTime('F', 2)", value: -0.2 * Math.log(1 - (1.6 / 2) ** 2), tol: 2e-3 },
    { name: 'T a 4×: 0,40 s (fra 40 ms e 3 s)', fn: "tripTime('T', 4)", value: -2.3 * Math.log(1 - (1.6 / 4) ** 2), tol: 4e-3 },
    { name: '1,5× non salta, né F né T', fn: "tripTime('F', 1.5) === Infinity && tripTime('T', 1.5) === Infinity", value: true },
    { name: 'spunto a 1×: il rapido salta, il ritardato no', fn: "tripTime('F', 1, true) < 0.05 && tripTime('T', 1, true) === Infinity", value: true },
    { name: 'pagina: F, 10× mostra 5,2 ms', fn: `(${setRange('rating', 3)}, ${setRange('mult', 7)}, /5,2\\s*ms/.test(document.getElementById('big').textContent) && Math.abs(+document.getElementById('big').dataset.seconds - tripTime('F', 10)) < 1e-12)`, value: true },
    { name: 'pagina: T con spunto a 1× → non salta', fn: `(${setRange('mult', 2)}, document.getElementById('type-t').click(), document.getElementById('inrush').click(), document.getElementById('big').dataset.blown === '0' && /non salta/.test(document.getElementById('big').textContent))`, value: true },
    // NUOVO (punto 4)
    { name: 'ricambio: prescritto, potere d’interruzione, AC/DC, dimensioni, serie', fn: "(t => /prescritto/.test(t) && /potere d.interruzione/.test(t) && /continua/.test(t) && /dimensioni/.test(t) && /serie/.test(t) && /curva/.test(t))(document.querySelector('.repair').textContent)", value: true },
    // Punto 24 (seconda revisione): L e H sono classi del potere d'interruzione, non vetro e ceramica.
    { name: 'potere d’interruzione: L basso, H alto, dalla sigla; mai «L vetro, H ceramica»', fn: "(t => /L[^.;]{0,20}bass/.test(t) && /H[^.;]{0,20}alt/.test(t) && !/L (è il |= )?vetro/.test(t) && !/H (la |è la )?ceramica/.test(t) && !/vetro, poco potere/.test(t))(document.body.textContent.replace(/\\s+/g, ' '))", value: true },
  ],
  'fuse-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (a => a.style.visibility === 'hidden' && (document.getElementById('verify').click(), a.style.visibility === ''))(document.getElementById('arrows')))", value: true },
    { name: 'quiz: i diodi non si illuminano, e tornano a farlo dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (ds => ds.length === 4 && ds.every(d => !d.classList.contains('on') && d.querySelector('.halo').style.opacity === '0') && (document.getElementById('verify').click(), ds.some(d => d.classList.contains('on') && Number(d.querySelector('.halo').style.opacity) > 0)))(['d1', 'd2', 'd3', 'd4'].map(id => document.getElementById(id))))", value: true },
    { name: 'quiz: niente correnti nei rami né diodo in corto disegnato, e tornano dopo «Verifica»', fn: "(Math.random = () => 3.5/7, document.getElementById('quiz').click(), document.getElementById('current-reading').textContent === '' && !document.getElementById('d3').classList.contains('shorted') && (document.getElementById('verify').click(), /Nei rami/.test(document.getElementById('current-reading').textContent) && document.getElementById('d3').classList.contains('shorted')))", value: true },
    // secondario 12 V~ con 0,5 Ω, fusibile 1 A T, ponte di Shockley, 2200 µF, rami 470 · 150 · 68 Ω
    { name: 'sano: il fusibile regge (≈ 0,68 A efficaci)', fn: "!solve('ok').fuseBlown && solve('ok').fuseRms > 0.5 && solve('ok').fuseRms < 1", value: true },
    { name: 'sano: uscita 4→5 fra 13 e 15 V⎓', fn: "(v => v > 13 && v < 15)(measure(4, 5, 'ok', 'dc'))", value: true },
    { name: 'sano: fusibile 1→2 in ohm 0,1 Ω', fn: "measure(1, 2, 'ok', 'ohm')", value: 0.1, tol: 0.005 },
    { name: 'sano: a valle 4→5 = tre rami in parallelo 42,6 Ω', fn: "measure(4, 5, 'ok', 'ohm')", value: 1 / (1 / 470 + 1 / 150 + 1 / 68), tol: 0.1 },
    // Punto 27 (seconda revisione): il voltmetro da 10 MΩ è nel circuito, come nel ponte. D3 in corto, fusibile
    // saltato, 1→2 in V~: conto indipendente D3_12 ≈ 11,78 V (senza voltmetro sarebbero 11,97).
    { name: 'D3 in corto: 1→2 in V~ col voltmetro da 10 MΩ ≈ 11,78 V', fn: "measure(1, 2, 'd-short', 'ac')", value: D3_12, tol: 0.03 },
    { name: 'D3 in corto: senza voltmetro sarebbero 11,97; il voltmetro toglie almeno 0,1 V', fn: "measure(1, 2, 'd-short', 'ac') < 11.9", value: true },
    { name: 'pagina: V~ dichiarato true-RMS, voltmetro nel circuito', fn: "(t => /true-RMS/.test(t) && /10 MΩ fra il rosso e il nero/.test(t) && !/10 MΩ è trascurato/.test(t))(document.body.textContent)", value: true },
    // SOSTITUISCE «12 V~ ai capi, entro 0,3 V»: col voltmetro nel circuito il punto 2 e il punto 3 restano appesi ciascuno
    // a un diodo, due cadute da ≈ 0,24 V a 1,7 µA: √(144 − 2 × 0,478 × 10,80 + 0,478²) ≈ 11,57 V (senza voltmetro 11,95).
    { name: 'vecchio: aperto, uscita 0', fn: "solve('old').fuseBlown && Math.abs(measure(4, 5, 'old', 'dc')) < 0.05", value: true },
    { name: 'vecchio: ≈ 11,6 V~ ai capi (la diga, col voltmetro)', fn: "measure(1, 2, 'old', 'ac')", value: D_OLD, tol: 0.05 },
    { name: 'vecchio: a valle normale, vetro pulito', fn: "Math.abs(measure(4, 5, 'old', 'ohm') - measure(4, 5, 'ok', 'ohm')) < 0.01 && solve('old').look === 'gap'", value: true },
    { name: 'elettrolitico in corto: salta, a valle ≈ 0,05 Ω, annerito', fn: "solve('cap-short').fuseBlown && measure(4, 5, 'cap-short', 'ohm') < 0.06 && solve('cap-short').look === 'soot'", value: true },
    { name: 'diodo in corto: salta, 3→5 ≈ 0, a valle normale', fn: "solve('d-short').fuseBlown && measure(3, 5, 'd-short', 'ohm') < 0.02 && Math.abs(measure(4, 5, 'd-short', 'ohm') - 42.55) < 0.1", value: true },
    { name: 'ramo C in corto: a valle ≈ 0,5 Ω; staccato, torna 114 Ω', fn: "(setFault('load-c'), setMode('ohm'), setConnector('c', false), setProbes(4, 5), Math.abs(+document.getElementById('big').dataset.ohms - 1 / (1 / 470 + 1 / 150)) < 0.1 && measure(4, 5, 'load-c', 'ohm') < 0.6)", value: true },
    { name: 'ramo C staccato: il fusibile nuovo regge; ricollegato salta', fn: "(setFault('load-c'), setConnector('c', false), replaceFuse() && (setConnector('c', true), fuseState().open))", value: true },
    { name: 'elettrolitico in corto: il fusibile nuovo salta di nuovo', fn: "(setFault('cap-short'), replaceFuse() === false && fuseState().open)", value: true },
    { name: 'pagina: vecchio, 1→2 in V~ mostra ≈ 12 V', fn: "(setFault('old'), setMode('ac'), setProbes(1, 2), Math.abs(+document.getElementById('big').dataset.volts - measure(1, 2, 'old', 'ac')) < 1e-9 && /^1[12],\\d\\s*V$/.test(document.getElementById('big').textContent.trim()))", value: true },
    { name: 'pagina: tabella, diodo in corto 3→5 in ohm', fn: "(setFault('d-short'), +document.querySelector('[data-key=rd3]').dataset.ohms)", value: 0.01, tol: 0.005 },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    // NUOVO (punto 4)
    { name: 'ricambio: prescritto, potere d’interruzione, AC/DC, dimensioni, serie', fn: "(t => /prescritto/.test(t) && /potere d.interruzione/.test(t) && /continua/.test(t) && /dimensioni/.test(t) && /serie/.test(t))(document.getElementById('fuse-spare').textContent)", value: true },
    // Punto 24 (seconda revisione): L e H sono classi del potere d'interruzione, non vetro e ceramica.
    { name: 'potere d’interruzione: L basso, H alto, dalla sigla; mai «L vetro, H ceramica»', fn: "(t => /L[^.;]{0,20}bass/.test(t) && /H[^.;]{0,20}alt/.test(t) && !/L (è il |= )?vetro/.test(t) && !/H (la |è la )?ceramica/.test(t) && !/vetro, poco potere/.test(t))(document.body.textContent.replace(/\\s+/g, ' '))", value: true },
    // Revisione dei guasti (2026-12-05): fusibile aperto misurato in ohm nel circuito. L'ohmmetro (3 V dietro 1 kΩ) gira per
    // l'avvolgimento (0,5 Ω), due diodi in serie e i tre rami (42,55 Ω): I = (3 − 2 × 0,563) ÷ 1043 = 1,797 mA,
    // fra i puntali 3 − 1,797 = 1,203 V → 669,5 Ω, non OL. La pagina lo dice sotto la tabella.
    { name: 'fusibile vecchio: in ohm nel circuito ≈ 670 Ω (due diodi e i rami), non OL', fn: "measure(1, 2, 'old', 'ohm')", value: 669.5, tol: 3 },
    { name: 'pagina: sotto la tabella, il fusibile aperto montato non legge OL', fn: "(t => /fusibile montato/.test(t) && /non leggi OL/.test(t) && /diodi del ponte/.test(t) && /sfilalo/.test(t))(document.querySelector('main').textContent)", value: true },
    { name: 'giro guidato, sano: 683 mA su 1 A, fusibile 0,10 Ω, a valle 42,6 Ω', fn: "(setFault('ok'), tour.open(false), tour.show(3), (r => (tour.close(), setMode('dc'), r))((s => s.length === 7 && s[0].amps === '683 mA' && s[2].ohms === '0,10 Ω' && s[3].ohms === '42,6 Ω' && /42,6\\s*Ω/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato: elettrolitico in corto, 0,05 Ω a valle e 15,8 A per 23,8 ms; diodo in corto, 0,01 Ω sul ponte', fn: "(setFault('cap-short'), tour.open(false), (a => (setFault('d-short'), (b => (tour.close(), setMode('dc'), a && b))((s => s[4].ohms === '0,01 Ω' && s[3].ohms === '42,6 Ω')(tour.state().steps))))((s => s[3].ohms === '0,05 Ω' && s[5].amps === '15,8 A' && s[5].text.includes('23,8 ms') && s[2].ohms === '604,9 Ω')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 5 && tour.state().steps.every(s => !/è l’elettrolitico|staccando il ramo|vecchio|non aveva un motivo|eppure il fusibile salta/.test(s.text))))", value: true },
  ],
  'ntc-varistor.html': [
    // modello della scheda: 230 V chiusi sul picco, 2,5 Ω di linea, 1 V per diodo; NTC 10 Ω a 25 °C, B 3000 K, 0,5 J/K, 12 mW/K
    { name: 'NTC: 10 Ω a 25 °C', fn: 'ntcR(25)', value: 10, tol: 1e-9 },
    { name: 'NTC: a 100 °C ≈ 1,33 Ω', fn: 'ntcR(100)', value: 10 * Math.exp(3000 * (1 / 373.15 - 1 / 298.15)), tol: 1e-9 },
    { name: 'senza NTC: picco = 323 V ÷ 2,5 Ω (129 A)', fn: 'model(470e-6, 100).without', value: (230 * Math.SQRT2 - 2) / 2.5, tol: 0.3 },
    { name: 'NTC fredda: picco ≈ 323 V ÷ 12,5 Ω (26–28 A)', fn: 'model(470e-6, 100).with', value: 27.5, tol: 1 },
    { name: 'NTC fredda, 47 µF: ≈ 25,8 A (il primo istante)', fn: 'model(47e-6, 100).with', value: (230 * Math.SQRT2 - 2) / 12.5, tol: 0.3 },
    { name: '100 W, due minuti: NTC ≈ 106 °C, ≈ 1,2 Ω', fn: '(m => Math.abs(m.tEnd - 106) < 3 && Math.abs(m.rEnd - 1.17) < 0.06)(model(470e-6, 100))', value: true },
    { name: '200 W: la NTC scende a ≈ 0,5 Ω', fn: 'model(470e-6, 200).rEnd', value: 0.54, tol: 0.05 },
    { name: 'NTC calda: il colpo passa (≈ 88 A)', fn: 'model(470e-6, 100).hot', value: 87.5, tol: 2 },
    { name: 'varistore: 2 µA a 325 V (non fa niente)', fn: 'movCurrent(325) * 1e6', value: 2.11, tol: 0.05 },
    // SOSTITUISCE 'colpo 2 kV: tosato a ≈ 796 V, 25 J' (!s.exploded → s.valid): conto indipendente, passo 10 ns: 795,8 V, 25,2 J
    { name: 'colpo 2 kV: tosato a ≈ 796 V, 25 J, nel modello', fn: "(s => Math.abs(s.vmax - 796) < 6 && Math.abs(s.energy - 25.2) < 1 && s.valid && !s.overLimit && s.state === 'tiene')(surge(2))", value: true },
    // SOSTITUISCE 'colpo 6 kV: 126 J, esplode': oltre 100 J il modello si ferma (conto indipendente: 125,8 J, 100 J superati a 74,6 µs)
    { name: 'colpo 6 kV: 126 J col varistore intatto, fuori modello', fn: "(s => Math.abs(s.energy - 125.8) < 3 && s.overLimit && !s.valid && s.state === 'fuori modello' && Math.abs(s.crackAt * 1e6 - 74.6) < 2)(surge(6))", value: true },
    { name: 'colpo 8 kV: picco prima del guasto ≈ 855 V, 181 J ipotetici', fn: "(s => Math.abs(s.vmax - 855.4) < 6 && Math.abs(s.energy - 181.1) < 4 && s.overLimit)(surge(8))", value: true },
    { name: 'colpo 4 kV: 73 J, al limite ma nel modello', fn: "(s => Math.abs(s.energy - 72.9) < 2 && s.valid && s.state === 'al limite')(surge(4))", value: true },
    { name: 'pagina: #big mostra il picco con la NTC fredda', fn: "(document.getElementById('scen-with').click(), /28\\s*A/.test(document.getElementById('big').textContent) && Math.abs(+document.getElementById('big').dataset.amps - model(470e-6, 100).with) < 1e-9)", value: true },
    { name: 'pagina: senza NTC, 1000 µF → #big = modello', fn: `(${setRange('cap', 4)}, document.getElementById('scen-without').click(), Math.abs(+document.getElementById('big').dataset.amps - model(1000e-6, 100).without) < 1e-9 && /129\\s*A/.test(document.getElementById('big').textContent))`, value: true },
    // SOSTITUISCE 'pagina: colpo 6 kV → esploso, picco = modello' (data-exploded → data-over-limit, data-state; niente «salvo»)
    { name: 'pagina: colpo 6 kV → fuori modello, niente «salvo»', fn: `(${setRange('kv', 6)}, document.getElementById('big2').dataset.overLimit === '1' && document.getElementById('big2').dataset.state === 'fuori modello' && Math.abs(+document.getElementById('big2').dataset.volts - surge(6).vmax) < 1e-9 && !document.getElementById('model-limit').hidden && /modello non vale più/.test(document.getElementById('model-limit').textContent) && /in corto/.test(document.getElementById('model-limit').textContent) && /si apre/.test(document.getElementById('model-limit').textContent) && !/salvo/.test(document.body.textContent))`, value: true },
    { name: 'pagina: colpo 2 kV → nel modello, nessun avviso', fn: `(${setRange('kv', 3)}, document.getElementById('big2').dataset.overLimit === '0' && document.getElementById('model-limit').hidden)`, value: true },
    // NUOVI (punto 21): ½ C V², 470 µF a 230·√2 − 2 V = 323,3 V → 24,6 J; 1000 µF → 52,3 J
    { name: 'pagina: 470 µF carico, ½CV² ≈ 24,6 J e link al condensatore', fn: `(${setRange('cap', 3)}, Math.abs(+document.getElementById('cap-energy').dataset.joules - 0.5 * 470e-6 * (230 * Math.SQRT2 - 2) ** 2) < 0.01 && !!document.querySelector('#cap-energy a[href^="capacitor.html"]') && /25 J/.test(document.querySelector('.repair').textContent))`, value: true },
    { name: 'pagina: 1000 µF, ½CV² ≈ 52 J', fn: `(${setRange('cap', 4)}, +document.getElementById('cap-energy').dataset.joules)`, value: 0.5 * 1000e-6 * (230 * Math.SQRT2 - 2) ** 2, tol: 0.01 },
    // NUOVO (punto 5)
    { name: 'ricambio del varistore: VAC, energia, corrente impulsiva, limitazione, termica', fn: "(t => /275 VAC/.test(t) && /energia/.test(t) && /corrente impulsiva/.test(t) && /limitazione/.test(t) && /protezione termica/.test(t))(document.getElementById('mov-spare').textContent)", value: true },
  ],
  'ntc-varistor-faults.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (a => a.style.visibility === 'hidden' && (document.getElementById('verify').click(), a.style.visibility === ''))(document.getElementById('arrows')))", value: true },
    // spina staccata: fusibile 0,05 Ω, NTC 10 Ω, primario 5 Ω, varistore 10 GΩ in ohm; attaccata: 230 → 13 V, carico 1,5 Ω
    { name: 'sano: spina 1→2 ≈ 15,05 Ω', fn: "measure(1, 2, 'ok', 'ohm')", value: 15.05, tol: 0.01 },
    { name: 'sano: fusibile 1→3 ≈ 0,05 Ω', fn: "measure(1, 3, 'ok', 'ohm')", value: 0.05, tol: 0.001 },
    { name: 'sano: varistore 3→2 legge NTC + primario (15 Ω)', fn: "measure(3, 2, 'ok', 'ohm')", value: 15, tol: 0.01 },
    { name: 'sano: primario-secondario isolati (OL)', fn: "measure(1, 5, 'ok', 'ohm') === Infinity", value: true },
    { name: 'sano: secondario ≈ 12,5 V~, NTC calda ≈ 72 °C', fn: "(s => Math.abs(measure(5, 6, 'ok', 'ac') - 12.5) < 0.1 && Math.abs(s.tNtc - 72) < 3)(solve('ok'))", value: true },
    { name: 'NTC aperta: spina OL, fusibile sano, NTC OL', fn: "measure(1, 2, 'ntc-open', 'ohm') === Infinity && measure(1, 3, 'ntc-open', 'ohm') < 0.1 && measure(3, 4, 'ntc-open', 'ohm') === Infinity", value: true },
    { name: 'NTC aperta: primario sano 5 Ω, secondario 0 V', fn: "Math.abs(measure(4, 2, 'ntc-open', 'ohm') - 5) < 0.01 && measure(5, 6, 'ntc-open', 'ac') === 0", value: true },
    { name: 'varistore in corto: fusibile OL, 3→2 ≈ 2,14 Ω', fn: "measure(1, 3, 'mov-short', 'ohm') === Infinity && Math.abs(measure(3, 2, 'mov-short', 'ohm') - 2.5 * 15 / 17.5) < 0.01", value: true },
    { name: 'varistore esploso: ohm come da sano, secondario sano', fn: "[[1,2],[1,3],[3,4],[3,2],[4,2]].every(([a,b]) => Math.abs(measure(a, b, 'mov-blown', 'ohm') / measure(a, b, 'ok', 'ohm') - 1) < 1e-6) && measure(5, 6, 'mov-blown', 'ac') === measure(5, 6, 'ok', 'ac')", value: true },
    { name: 'varistore esploso: si vede a vista', fn: "look('mov-blown').mov !== look('ok').mov", value: true },
    { name: 'V~ sul primario: non si misura (NaN)', fn: "Number.isNaN(measure(1, 2, 'ok', 'ac'))", value: true },
    { name: 'pagina: NTC aperta, puntali 3→4 mostra OL', fn: "(setFault('ntc-open'), setProbes(3, 4), document.getElementById('big').textContent.trim() === 'OL' && document.getElementById('big').dataset.ohms === 'Infinity')", value: true },
    { name: 'pagina: secondario in V~ = risolutore', fn: "(setFault('ok'), setMode('ac'), setProbes(5, 6), Math.abs(+document.getElementById('big').dataset.volts - solve('ok').vsec) < 1e-9 && /12,5\\d?\\s*V/.test(document.getElementById('big').textContent))", value: true },
    { name: 'pagina: tabella, varistore in corto 3→2', fn: "(setFault('mov-short'), +document.querySelector('[data-key=rmov]').dataset.value)", value: 2.5 * 15 / 17.5, tol: 0.01 },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    // NUOVO (punto 5, rimando)
    { name: 'ricambio: rimanda alla scheda per il varistore', fn: "!!document.querySelector('.repair a[href^=\"ntc-varistor.html\"]')", value: true },
    // Revisione dei guasti (2026-12-05): col varistore in corto (2,5 Ω) anche NTC e primario, misurati nel circuito, leggono
    // meno: 10 ∥ (2,5 + 5) = 4,29 Ω e 5 ∥ (10 + 2,5) = 3,57 Ω. Sono sani, e la spiegazione lo dice.
    { name: 'varistore in corto: NTC 10 ∥ 7,5 = 4,29 Ω', fn: "ohms(3, 4, 'mov-short')", value: 75 / 17.5, tol: 0.005 },
    { name: 'varistore in corto: primario 5 ∥ 12,5 = 3,57 Ω', fn: "ohms(4, 2, 'mov-short')", value: 62.5 / 17.5, tol: 0.005 },
    { name: 'varistore in corto: la spiegazione dice che NTC e primario sono sani', fn: "(setFault('mov-short'), (t => /4,29 Ω e 3,57 Ω/.test(t) && /sono sani/.test(t))(document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'giro guidato, sano: 15,0 Ω alla spina, 12,5 V e 8,31 A al secondario, NTC calda 2,55 Ω', fn: "(setFault('ok'), tour.open(false), tour.show(5), (r => (tour.close(), setMode('ohm'), r))((s => s.length === 9 && s[0].ohms === '15,0 Ω' && s[5].volts === '12,5 V' && s[5].amps === '8,31 A' && s[6].ohms === '2,55 Ω' && s[6].amps === '470 mA' && /12,5\\s*V/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato: varistore in corto, 2,14 Ω fra 3 e 2 e NTC che legge 4,29 Ω; NTC aperta, OL e niente passo «a caldo»', fn: "(setFault('mov-short'), tour.open(false), (a => (setFault('ntc-open'), (b => (tour.close(), setMode('ohm'), a && b))((s => s.length === 8 && s[2].ohms === 'OL' && s[5].volts === '0,00 V')(tour.state().steps))))((s => s.length === 8 && s[1].ohms === 'OL' && s[2].ohms === '4,29 Ω' && s[3].ohms === '2,14 Ω' && s[4].ohms === '3,57 Ω')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 7 && tour.state().steps.every(s => !/varistore in corto|NTC è sana|esploso legge|2,5 Ω/.test(s.text))))", value: true },
  ],
  'power-supply-lab.html': [
    { name: 'quiz: le frecce delle correnti spariscono, e tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (a => a.style.visibility === 'hidden' && (document.getElementById('verify').click(), a.style.visibility === ''))(document.getElementById('arrows')))", value: true },
    { name: 'quiz: i diodi non si illuminano, e tornano a farlo dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (ds => ds.length === 4 && ds.every(d => !d.classList.contains('on') && d.querySelector('.halo').style.opacity === '0') && (document.getElementById('verify').click(), ds.some(d => d.classList.contains('on') && Number(d.querySelector('.halo').style.opacity) > 0)))(['d1', 'd2', 'd3', 'd4'].map(id => document.getElementById(id))))", value: true },
    { name: 'quiz: niente watt, termometro, diga e causa del salto, e tornano dopo «Verifica»', fn: "(Math.random = () => 6.5/8, document.getElementById('quiz').click(), document.getElementById('heat-line').hidden && document.querySelector('.dam-figure').hidden && document.getElementById('thermo').hasAttribute('hidden') && !/7805/.test(document.getElementById('meter-note').textContent + document.getElementById('scope-state').textContent) && (document.getElementById('verify').click(), !document.getElementById('heat-line').hidden && /W/.test(document.getElementById('heat-line').textContent) && !document.querySelector('.dam-figure').hidden && !document.getElementById('thermo').hasAttribute('hidden') && /7805/.test(document.getElementById('meter-note').textContent) && /7805/.test(document.getElementById('scope-state').textContent)))", value: true },
    SCOPE_BOX,
    // Punto 18: lo schema si ingrandisce del doppio in una finestra che scorre; IN e OUT passano da ≈ 13 a ≈ 25 px (corpo del carattere a 380 px; la finestra ha un bordo, quindi 1,9 volte),
    // la pagina non scorre di lato, i fili dei puntali si nascondono.
    { name: 'schema: ingrandisci raddoppia le scritte, niente scroll di lato', fn: "(() => { const t = [...document.querySelectorAll('#circuit text')].find(x => x.textContent === 'IN'); const px = () => t.getScreenCTM().a * parseFloat(getComputedStyle(t).fontSize); const h0 = px(); document.getElementById('zoom').click(); const h1 = px(), sw = document.documentElement.scrollWidth; const ok = h1 / h0 > 1.8 && h1 >= 22 && sw <= innerWidth && getComputedStyle(document.getElementById('leads')).display === 'none' && document.getElementById('circuit-wrap').scrollWidth > document.getElementById('circuit-wrap').clientWidth; document.getElementById('zoom').click(); return ok && Math.abs(px() - h0) < 0.1; })()", value: true },
    // secondario 12 V~ con 0,5 Ω, ponte di Shockley, 1000 µF + 0,1 Ω, 7805 di comportamento, carico 25 Ω + LED spia
    { name: 'sano: uscita 4→5 = 5,00 V ± 0,05', fn: "measure(4, 5, 'ok', 'dc')", value: 5, tol: 0.05 },
    { name: 'sano: secondario 1→2 ≈ 12 V~', fn: "measure(1, 2, 'ok', 'ac')", value: 12, tol: 0.3 },
    { name: 'sano: ingresso 7805 fra 13 e 15,5 V⎓', fn: "(v => v > 13 && v < 15.5)(measure(3, 5, 'ok', 'dc'))", value: true },
    { name: 'sano: valle sopra 7 V, ripple a 100 Hz', fn: "scopeStats('ok').min > 7 && scopeStats('ok').freq === 100", value: true },
    { name: 'sano: rampa di scarica = I/C = 0,208/1000 µF', fn: "scopeStats('ok').ramp", value: 0.208, tol: 0.02 },
    { name: 'sano: 7805 fra 50 e 100 °C, niente protezione', fn: "(s => !s.thermal && s.tempOn > 50 && s.tempOn < 100)(solve('ok'))", value: true },

    // --- tre guasti dell'elettrolitico (sostituiscono «ESR alta: V⎓ uscita poco sotto 5, picco-picco > 0,5»
    //     e «ESR alta: valle dell’ingresso sotto 7 V», che erano il guasto unico 100 µF + 5 Ω) ---
    { name: 'capacità ridotta: valle 3→5 fra 4 e 7 V', fn: "(v => v > 4 && v < 7)(scopeStats('c-low').min)", value: true },
    { name: 'capacità ridotta: Vpp 3→5 fra 9 e 11', fn: "(v => v > 9 && v < 11)(scopeStats('c-low').pp)", value: true },
    { name: 'capacità ridotta: rampa 2,08 V/ms (I/C)', fn: "scopeStats('c-low').ramp", value: 2.08, tol: 0.15 },
    { name: 'capacità ridotta: 100 Hz, uscita V⎓ 4,6–4,98, Vpp uscita > 0,5', fn: "scopeStats('c-low').freq === 100 && (v => v > 4.6 && v < 4.98)(measure(4, 5, 'c-low', 'dc')) && scopeStats('c-low', 4, 5).pp > 0.5", value: true },
    { name: 'ESR alta: valle 3→5 = 10,8 V, sopra 7', fn: "scopeStats('esr').min", value: 10.84, tol: 0.3 },
    { name: 'ESR alta: Vpp 3→5 = 4,1', fn: "scopeStats('esr').pp", value: 4.11, tol: 0.2 },
    { name: 'ESR alta: rampa giusta, 0,208 V/ms', fn: "scopeStats('esr').ramp", value: 0.208, tol: 0.03 },
    { name: 'ESR alta: 100 Hz, uscita 5,00 V⎓ senza buchi', fn: "scopeStats('esr').freq === 100 && Math.abs(measure(4, 5, 'esr', 'dc') - 5) < 0.05 && scopeStats('esr', 4, 5).pp < 0.05", value: true },
    { name: 'tutte e due: valle 4–7 V, Vpp 9–11, 100 Hz', fn: "(s => s.min > 4 && s.min < 7 && s.pp > 9 && s.pp < 11 && s.freq === 100)(scopeStats('c-worn'))", value: true },
    { name: 'tutte e due: rampa 2,07 V/ms, uscita V⎓ 4,6–4,98', fn: "(r => Math.abs(r - 2.07) < 0.15)(scopeStats('c-worn').ramp) && (v => v > 4.6 && v < 4.98)(measure(4, 5, 'c-worn', 'dc'))", value: true },
    { name: 'separa C da ESR: rampa c-low > 1,5, esr < 0,3', fn: "scopeStats('c-low').ramp > 1.5 && scopeStats('esr').ramp < 0.3", value: true },
    { name: 'separa ESR da sano: Vpp oltre 2× con la stessa rampa', fn: "scopeStats('esr').pp > 2 * scopeStats('ok').pp && Math.abs(scopeStats('esr').ramp - scopeStats('ok').ramp) < 0.03", value: true },
    { name: 'separa c-low da c-worn: prova fuori, ESR 0,1 contro 5', fn: "(a => a.c === 100e-6 && a.esr === 0.1)(capTest('c-low')) && (b => b.c === 100e-6 && b.esr === 5)(capTest('c-worn')) && (e => e.c === 1000e-6 && e.esr === 5)(capTest('esr'))", value: true },
    { name: 'pagina: tutte e due, la prova mostra 100 µF e 5 Ω', fn: "(setFault('c-worn'), document.getElementById('cap-test').click(), (t => /100\\s*µF/.test(t) && /5\\s*Ω/.test(t))(document.getElementById('cap-test-result').textContent))", value: true },
    // sostituisce «pagina: ESR alta, 4→5 in V⎓ mostra measure» (che cercava 4,86 V col guasto unico)
    { name: 'pagina: capacità ridotta, 4→5 in V⎓ mostra measure', fn: "(setFault('c-low'), setProbes(4, 5), setMode('dc'), (m => Math.abs(+document.getElementById('big').dataset.volts - m) < 1e-9 && document.getElementById('big').textContent.replace(/\\s/g, ' ') === m.toFixed(2).replace('.', ',') + ' V')(measure(4, 5, 'c-low', 'dc')))", value: true },
    // sostituisce «pagina: tabella ESR, picco-picco in uscita è un indizio»
    { name: 'pagina: tabella capacità ridotta, Vpp in uscita e rampa sono indizi', fn: "(setFault('c-low'), (r => +r.dataset.volts > 0.5 && r.classList.contains('evidence'))(document.querySelector('[data-key=ppout]')) && document.querySelector('[data-key=ramp]').classList.contains('evidence'))", value: true },
    { name: 'pagina: tabella ESR alta, rampa non è un indizio, ripple sì', fn: "(setFault('esr'), !document.querySelector('[data-key=ramp]').classList.contains('changed') && document.querySelector('[data-key=rin]').classList.contains('evidence'))", value: true },
    { name: 'pagina: ripple scritto in Vpp e in V~ efficaci', fn: "(setFault('esr'), /Vpp/.test(document.getElementById('pp').textContent) && /V~ efficaci/.test(document.querySelector('[data-key=rin]').cells[1].textContent) && /true-RMS/.test(document.getElementById('mode-help').textContent))", value: true },

    { name: 'diodo aperto: ripple 1,6–2,6 volte, a 50 Hz', fn: "(k => k > 1.6 && k < 2.6)(measure(3, 5, 'd-open', 'ac') / measure(3, 5, 'ok', 'ac')) && rippleFreq('d-open') === 50", value: true },
    { name: 'diodo aperto: l’uscita tiene i 5 V', fn: "measure(4, 5, 'd-open', 'dc')", value: 5, tol: 0.05 },
    { name: 'carico in corto: uscita ≈ 0', fn: "measure(4, 5, 'short', 'dc')", value: 0, tol: 0.05 },
    { name: 'carico in corto: in limite l’ingresso cala di oltre 2 V', fn: "measure(3, 5, 'short', 'dc', 'on') < measure(3, 5, 'ok', 'dc') - 2", value: true },
    { name: '7805 che scalda: oltre 150 °C, protezione termica', fn: "(s => s.thermal && s.tempOn > 150)(solve('heavy'))", value: true },
    { name: '7805 che scalda: acceso 5 V, spento 0', fn: "Math.abs(measure(4, 5, 'heavy', 'dc', 'on') - 5) < 0.05 && Math.abs(measure(4, 5, 'heavy', 'dc', 'off')) < 0.05", value: true },

    // --- 7805 sano: caduta prevista, non «diga» (punto 13). 14,18 − 5 = 9,18 V; I = 0,2 + 0,003 + 0,005 A ---
    // Punto 28 (seconda revisione): il termometro segna il chip; il dissipatore è 6 °C/W più freddo.
    // Sano: 25 + 25 × P per il chip, 25 + 19 × P per il dissipatore; P ≈ 1,935 W → 73,4 e 61,8 °C.
    { name: 'temperatura: dissipatore = 25 + 19 × P ≈ 61,8 °C, chip ≈ 73,4 °C', fn: "(s => Math.abs(sinkTemp('ok') - (25 + 19 * s.pOn)) < 1e-9 && Math.abs(sinkTemp('ok') - 61.8) < 0.5 && Math.abs(s.tempOn - 73.4) < 0.5)(solve('ok'))", value: true },
    { name: 'pagina: il termometro è del chip, il dissipatore scritto a parte', fn: "(setFault('ok'), (t => /chip/.test(t) && /dissipatore/.test(t) && t.includes(Math.round(sinkTemp('ok')) + ' °C') && !/Il termometro è sul dissipatore/.test(document.body.textContent))(document.getElementById('heat-line').textContent))", value: true },
    // Punto 29: 5 V su 25 Ω = 200 mA, 1 W; il carico noto si guarda con l'ingresso, niente «il guasto è a valle» certo.
    { name: 'riparare: carico staccato non basta, carico noto da 200 mA e ingresso', fn: "(t => /primo sospetto/.test(t) && /non è certo/.test(t) && /200 mA: 25 Ω/.test(t) && /3 → 5/.test(t))(document.getElementById('load-check').textContent) && !/Se tornano i 5 V, il guasto è a valle\\./.test(document.body.textContent)", value: true },
    { name: '7805 sano: caduta ingresso−uscita 9,18 V', fn: "regDrop('ok').drop", value: 9.18, tol: 0.15 },
    { name: '7805 sano: potenza = caduta × corrente ≈ 1,91 W', fn: "(r => Math.abs(r.watts - 1.91) < 0.08 && Math.abs(r.watts - r.drop * r.amps) / r.watts < 0.05)(regDrop('ok'))", value: true },
    { name: 'pagina: niente regola della diga sul 7805 sano', fn: "!/vale anche dentro il 7805/.test(document.body.textContent) && /^9,1\\d V$/.test(document.getElementById('reg-drop').textContent) && /aperto/.test(document.getElementById('reg-open-note').textContent)", value: true },
    { name: '7805 spento (aperto): uscita 0, ingresso tutto (> 15 V)', fn: "(r => r.vout < 0.05 && r.vin > 15)(regDrop('heavy', 'off'))", value: true },

    // --- soglie del 7805: 150 °C spegne, 130 °C riparte (punto 15) ---
    { name: 'soglie: il testo dice 150 e 130 °C', fn: "(setFault('heavy'), /150 °C/.test(document.getElementById('danger').textContent) && /130 °C/.test(document.getElementById('danger').textContent))", value: true },
    // SOSTITUISCE «in corto il termometro gira fra 130 e 150 °C» (accettava 124–156 °C): punti 26 e 31 della seconda revisione.
    // Conto indipendente: periodo = TAU·ln((Ton − 130)/(Ton − 150)) + TAU·ln((150 − Toff)/(130 − Toff)) (solve().tOn + tOff);
    // in 100 s le commutazioni sono 2 × 100 / periodo, a passi di 100 ms come a passi di 1 ms. Si parte da 140 °C, già nel ciclo.
    { name: 'soglie: passi da 100 ms, short e heavy restano fra 130 e 150 °C', fn: "['short', 'heavy'].every(f => thermalRun(f, 0.1, 60, 140).every(s => s.tj >= 130 - 1e-9 && s.tj <= 150 + 1e-9))", value: true },
    { name: 'soglie: commutazioni in 100 s = 2 × 100 / periodo, a 100 ms e a 1 ms', fn: "['short', 'heavy'].every(f => { const s = solve(f), want = 2 * 100 / (s.tOn + s.tOff); return [0.1, 0.001].every(dt => { const n = thermalRun(f, dt, 100, 140).reduce((a, x) => a + x.flips, 0); return Math.abs(n - want) <= 1.5; }); })", value: true },
    { name: 'soglie: dal circuito acceso, il primo spegnimento a 150 °C nel tempo giusto', fn: "(s => { const r = thermalRun('short', 0.001, 1, 25), k = r.findIndex(x => x.phase === 'off'); const want = 2 * Math.log((s.tempOn - 25) / (s.tempOn - 150)); return k >= 0 && Math.abs(r[k].t - want) <= 0.0011; })(solve('short'))", value: true },
    { name: 'soglie: dal vivo il termometro sta fra 130 e 150 °C e li tocca', fn: "new Promise(res => { setFault('short'); let hi = 0, lo = 1e9, seenOff = false, ok = true; const id = setInterval(() => { const s = thermalState(); if (s.tj > 150.01 || (seenOff && s.tj < 129.99)) ok = false; hi = Math.max(hi, s.tj); if (s.phase === 'off') seenOff = true; if (seenOff) lo = Math.min(lo, s.tj); }, 15); setTimeout(() => { clearInterval(id); res(ok && hi > 145 && lo < 135); }, 3500); })", value: true },

    // --- «Riduci movimento»: heavy e short restano distinguibili (punto 17); serve reducedMotion nella pagina ---
    { name: 'movimento ridotto: heavy fa vedere 5 V e 0 V in uscita', reducedMotion: 'reduce', fn: "new Promise(res => { setFault('heavy'); setProbes(4, 5); setMode('dc'); const seen = []; const id = setInterval(() => seen.push(+document.getElementById('big').dataset.volts), 50); setTimeout(() => { clearInterval(id); res(thermalState().reduced && seen.some(v => Math.abs(v - 5) < 0.05) && seen.some(v => Math.abs(v) < 0.05)); }, 8000); })", value: true },
    // SOSTITUISCE «short mai sopra 0,1 V» (passava anche con l'uscita sempre a zero): punto 31.
    // Acceso in limite 1,5 A × 0,05 Ω ≈ 75 mV, spento 0: si devono vedere tutti e due, e il termometro fra 130 e 150 °C.
    { name: 'movimento ridotto: short fa vedere ≈ 75 mV e 0, il ciclo fra 130 e 150 °C', reducedMotion: 'reduce', fn: "new Promise(res => { setFault('short'); setProbes(4, 5); setMode('dc'); const seen = [], temps = []; let warm = false; const id = setInterval(() => { seen.push(+document.getElementById('big').dataset.volts); const st = thermalState(); if (st.phase === 'off') warm = true; if (warm) temps.push(st.tj); }, 50); setTimeout(() => { clearInterval(id); const on = measure(4, 5, 'short', 'dc', 'on'); res(thermalState().reduced && Math.abs(on - 0.075) < 0.01 && seen.some(v => Math.abs(v - on) < 1e-6) && seen.some(v => Math.abs(v) < 0.005) && seen.every(v => v < 0.1) && temps.length > 20 && temps.every(t => t >= 129.99 && t <= 150.01)); }, 4000); })", value: true },

    // --- oscilloscopio: avviso del nero fuori massa (punto 1); massa = punto 5 ---
    { name: 'oscilloscopio: nero su 2 → avviso; nero su 5 → niente', fn: "(setProbes(1, 2), !document.getElementById('scope-ground-warn').hidden) && (setProbes(3, 5), document.getElementById('scope-ground-warn').hidden) && !!document.querySelector('.scope .scope-real')", value: true },

    { name: 'pagina: tabella, frequenza del ripple 50 Hz', fn: "(setFault('d-open'), +document.querySelector('[data-key=fin]').dataset.volts)", value: 50, tol: 0 },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    { name: 'in protezione termica la tabella non mostra temperature che il chip non raggiunge: 130…150 °C', fn: "(setFault('heavy'), document.querySelector('[data-key=\"temp\"]').cells[1].textContent === '130…150 °C ↯')", value: true },
    { name: 'a catena: elettrolitico in corto, fusibile saltato: tutto a zero, fusibile annerito, l’elettrolitico misura 0 Ω', fn: "(setFault('c-short'), Math.abs(measure(1,2,'c-short','ac')) < 0.01 && Math.abs(measure(3,5,'c-short')) < 0.01 && Math.abs(measure(4,5,'c-short')) < 0.01 && document.getElementById('fuse-body').classList.contains('blown') && capTest('c-short').short && /vittima, non il colpevole/.test(document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'gli altri guasti lasciano il fusibile sano', fn: "(setFault('short'), !document.getElementById('fuse-body').classList.contains('blown') && !capTest('short').short)", value: true },
    { name: 'prova dell’elettrolitico col guasto a catena: 0,0 Ω, in corto', fn: "(setFault('c-short'), document.getElementById('cap-test').click(), /0,0 Ω/.test(document.getElementById('cap-test-result').textContent))", value: true },
    // Revisione dei guasti (2026-12-05): il tester da 10 MΩ è nel circuito. Fra una ricarica e l'altra i capi del secondario
    // sono appesi ai diodi e i 10 MΩ li tirano verso l'altro puntale. Conti a mano, con e = 16,97 V · sen:
    // 1 → 3 (positivo): il capo 1 sta sul positivo per mezza onda, nell'altra scende di |e| meno un diodo a 1 µA (0,2 V):
    //   media ≈ −16,97 ÷ π + 0,1 + 0,15 (le due ricariche) ≈ −5,15 V. Senza lo strumento la pagina dava −8,89 V.
    // 1 → 4 (uscita, 5 V fermi): fermo a 0 finché l'altro capo non tocca massa (e > 5,2) o il positivo (|e| > 9,4):
    //   [16,97 · 2cos(0,311) − 5,2 · (π − 0,623) + 9,4 · (π − 1,174) − 16,97 · 2cos(0,587)] ÷ 2π ≈ 1,50 V. Prima: 0,29 V.
    // 1 → 5 (massa): mezza onda meno un diodo, ≈ 16,97 ÷ π − 0,1 − 0,15 ≈ 5,15 V (come nel laboratorio del ponte: 5,10 V).
    { name: 'tester nel circuito: secondario → positivo ≈ −5,15 V⎓ (non −8,89)', fn: "measure(1, 3, 'ok')", value: -5.15, tol: 0.25 },
    { name: 'tester nel circuito: secondario → uscita ≈ 1,50 V⎓ (non 0,29)', fn: "measure(1, 4, 'ok')", value: 1.50, tol: 0.2 },
    { name: 'tester nel circuito: secondario → massa ≈ 5,15 V⎓', fn: "measure(2, 5, 'ok')", value: 5.15, tol: 0.25 },
    { name: 'tester nel circuito: scambiando i puntali cambia solo il segno', fn: "Math.abs(measure(3, 1, 'ok') + measure(1, 3, 'ok')) < 1e-9 && Math.abs(measure(4, 2, 'd-open') + measure(2, 4, 'd-open')) < 1e-9", value: true },
    { name: 'tester nel circuito: dove non conta non sposta niente (3 → 5, 4 → 5, 1 → 2)', fn: "Math.abs(measure(3, 5, 'ok') - (s => s.reduce((a, x) => a + x.v[2], 0) / s.length)(solve('ok').on)) < 1e-12 && Math.abs(measure(1, 2, 'ok', 'ac') - 11.9) < 0.1", value: true },
    { name: 'tester nel circuito: D1 aperto, il capo 2 resta sul positivo (0,07 V⎓, 0,36 V~)', fn: "Math.abs(measure(2, 3, 'd-open')) < 0.15 && measure(2, 3, 'd-open', 'ac') < 0.6", value: true },
    { name: 'tester nel circuito: fusibile saltato, tutto a zero e nessun errore', fn: "[1, 2].every(r => [3, 4, 5].every(b => Math.abs(measure(r, b, 'c-short')) < 0.005 && measure(r, b, 'c-short', 'ac') < 0.005))", value: true },
    { name: 'pagina: 1 → 3 mostra la lettura col tester dentro, e la nota lo dice', fn: "(setFault('ok'), setMode('dc'), setProbes(1, 3), /−5,0\\d V/.test(document.getElementById('big').textContent) && /10 MΩ fra il rosso e il nero/.test(document.querySelector('details').textContent))", value: true },
    { name: 'giro guidato, sano: 14,2 V dopo il ponte, 0,21 V/ms a 100 Hz, 9,18 V e 1,9 W sul 7805, 5,00 V e 200 mA', fn: "(setFault('ok'), tour.open(false), tour.show(3), (r => (tour.close(), setMode('dc'), setProbes(3, 5), r))((s => s.length === 6 && s[1].volts === '14,2 V' && s[2].amps === '0,21 V/ms' && s[2].ohms === '100 Hz' && s[3].volts === '9,18 V' && s[3].amps === '1,9 W' && s[3].ohms === '73 °C' && s[4].amps === '200 mA' && /9,18\\s*V/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato: capacità a 100 µF, rampa 2,08 V/ms e buchi fino a 3,60 V; diodo aperto, 50 Hz; corto, 150 °C ↯', fn: "(setFault('c-low'), tour.open(false), (a => (setFault('d-open'), (b => (setFault('short'), (c => (tour.close(), setFault('ok'), a && b && c))((s => s[3].ohms === '150 °C ↯' && s[4].ohms === '0,05 Ω' && !s[3].text.includes('valle'))(tour.state().steps))))((s => s[2].ohms === '50 Hz' && s[2].text.includes('una ricarica su due'))(tour.state().steps))))((s => s[2].amps === '2,08 V/ms' && s[2].text.includes('100 µF') && s[4].text.includes('3,60 V'))(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 5 && tour.state().steps.every(s => !/µF|seccato|ESR|D1|elettrolitico in corto|un decimo della capacità|Il carico prende/.test(s.text))))", value: true },
  ],
  // ---- Sezione 4, Il tempo e i segnali ----
  // Timer 555 a 9 V, R1 10 kΩ: acceso 0,693·(R1+R2)·C, spento 0,693·R2·C (conti a parte in Python).
  'timer-555.html': [
    { name: '68 kΩ, 10 µF → 0,98815 Hz, acceso 0,54065 s, spento 0,47134 s', fn: "(d => Math.abs(+d.hz - 0.98815) < 1e-4 && Math.abs(+d.high - 0.54065) < 1e-4 && Math.abs(+d.low - 0.47134) < 1e-4 && /0,988 Hz/.test(document.getElementById('big').textContent))(document.getElementById('big').dataset)", value: true },
    { name: '150 kΩ, 47 µF → 0,099018 Hz, un giro ogni 10 s', fn: "(setCap(47e-6), setR2(150), +document.getElementById('big').dataset.hz)", value: 0.099018, tol: 2e-6 },
    { name: '22 kΩ, 0,1 µF → 267,17 Hz, acceso il 59 % e il LED sembra fisso', fn: "(setCap(1e-7), setR2(22), (d => Math.abs(+d.hz - 267.166) < 0.01 && Math.abs(+d.duty - 0.59259) < 1e-4 && /267 Hz/.test(document.getElementById('big').textContent) && /acceso fisso/.test(document.getElementById('eye').textContent))(document.getElementById('big').dataset))", value: true },
    { name: '10 kΩ, 1 µF → 48,09 Hz: il LED sfarfalla', fn: "(setCap(1e-6), setR2(10), Math.abs(+document.getElementById('big').dataset.hz - 48.0898) < 0.005 && /sfarfalla/.test(document.getElementById('eye').textContent))", value: true },
    { name: 'forma: la carica finisce a 6 V, la scarica a 3 V', fn: "(t => Math.abs(waveAt(68e3, 10e-6, t.high - 1e-9).cap - 6) < 1e-5 && Math.abs(waveAt(68e3, 10e-6, t.period - 1e-9).cap - 3) < 1e-5 && waveAt(68e3, 10e-6, 0.1).out > 7 && waveAt(68e3, 10e-6, t.high + 0.1).out < 0.2)(timing(68e3, 10e-6))", value: true },
    { name: 'tester veloce: fa la media, 4,5318 V a 267 Hz, e lo dice', fn: "(setCap(1e-7), setR2(22), Math.abs(capAverage(22e3, 1e-7) - 4.53184) < 0.002 && /4,53 V/.test(document.getElementById('meter-note').textContent))", value: true },
    { name: 'tester a 19 kΩ e 0,1 µF, fase 0,4: 4,5369 V, senza aliasing (simulazione Python)', fn: "meterAt(19e3, 1e-7, 0.4 * timing(19e3, 1e-7).period)", value: 4.53686, tol: 0.001 },
    { name: '150 kΩ e 1 µF: il tester balla fra 3,69 e 5,32 V, e la frase lo dice', fn: "(setCap(1e-6), setR2(150), (m => Math.abs(m.lo - 3.6879) < 0.002 && Math.abs(m.hi - 5.3228) < 0.002)(meterSwing(150e3, 1e-6)) && /fra 3,69 V e 5,32 V/.test(document.getElementById('meter-note').textContent))", value: true },
    { name: 'movimento ridotto: il tester dice «fra 3 e 6 V», l’oscilloscopio è fermo', reducedMotion: 'reduce', fn: "(document.getElementById('meter').textContent === 'fra 3 e 6 V' && document.getElementById('trace-cap').getAttribute('d').length > 1000)", value: true },
  ],
  // Laboratorio del 555: letture del tester (media di 100 ms, la più bassa e la più alta su un giro), conti a parte in Python.
  'timer-555-faults.html': [
    { name: 'sano: condensatore, il numero salta fra 3,142 e 5,864 V', fn: "(m => Math.abs(m.min - 3.1421) < 0.01 && Math.abs(m.max - 5.8639) < 0.01)(measure(3, 7, 'ok'))", value: true },
    { name: 'sano: piedino 7 fra 0,10 e 8,589 V, LED fra 0,10 e 2,00 V', fn: "(a => (b => Math.abs(a.min - 0.1) < 0.005 && Math.abs(a.max - 8.5892) < 0.01 && Math.abs(b.max - 2) < 0.005 && Math.abs(b.min - 0.1) < 0.005)(measure(5, 7, 'ok')))(measure(2, 7, 'ok'))", value: true },
    { name: 'sano: un giro ogni 1,0120 s, il LED lampeggia', fn: "Math.abs(parts('ok').period - 1.011995) < 1e-5 && ledLooks('ok') === 'blink'", value: true },
    { name: 'condensatore staccato: il tester sta fermo, 4,512 V sul condensatore e 4,000 V in uscita', fn: "(a => (b => a.max - a.min < 0.005 && Math.abs(a.avg - 4.5118) < 0.003 && Math.abs(b.min - 4.0) < 0.005 && Math.abs(b.max - 4.0) < 0.005)(measure(4, 7, 'c-open')))(measure(3, 7, 'c-open'))", value: true },
    { name: 'condensatore staccato: giro di 5,06 µs, LED che sembra fisso', fn: "Math.abs(parts('c-open').period - 5.05997e-6) < 1e-9 && ledLooks('c-open') === 'looks-steady'", value: true },
    { name: 'condensatore staccato: a 1 s/div una striscia, a 5 µs/div l’onda ferma', fn: "(setFault('c-open'), setProbes(4, 7), setTimebase(1), scopeFrame('c-open').kind === 'band' && (setTimebase(0.000005), scopeFrame('c-open').kind === 'trigger'))", value: true },
    { name: 'condensatore in corto: 0 V sul condensatore, 7,8462 V sul piedino 7, LED fisso', fn: "measure(3, 7, 'c-short').max === 0 && Math.abs(measure(2, 7, 'c-short').avg - 7.84615) < 1e-4 && ledLooks('c-short') === 'steady'", value: true },
    { name: 'R1 interrotta: come il corto, ma piedino 7 a 0 V', fn: "measure(3, 7, 'r1-open').max === 0 && measure(2, 7, 'r1-open').max === 0 && measure(4, 7, 'r1-open').avg === 7.4 && ledLooks('r1-open') === 'steady'", value: true },
    { name: 'condensatore secco: giro di 0,10120 s, il tester salta poco (4,494–4,530 V)', fn: "(m => Math.abs(parts('c-dry').period - 0.1011995) < 1e-6 && Math.abs(m.min - 4.4941) < 0.01 && Math.abs(m.max - 4.5297) < 0.01 && ledLooks('c-dry') === 'fast')(measure(3, 7, 'c-dry'))", value: true },
    { name: 'R2 da 680 kΩ: giro di 9,496 s, LED lentissimo', fn: "Math.abs(parts('r2-wrong').period - 9.49612) < 1e-4 && ledLooks('r2-wrong') === 'very-slow'", value: true },
    { name: 'reset a massa: punto 6 a 0 V, uscita 0,1 V, LED spento', fn: "measure(6, 7, 'reset-low').avg === 0 && measure(4, 7, 'reset-low').avg === 0.1 && ledLooks('reset-low') === 'off'", value: true },
    { name: 'LED al contrario: sul punto 5 fino a 7,4 V invece di 2 V', fn: "Math.abs(measure(5, 7, 'led-reversed').max - 7.4) < 0.005 && Math.abs(measure(5, 7, 'ok').max - 2) < 0.005 && ledLooks('led-reversed') === 'off'", value: true },
    { name: 'pagina: la tabella marca l’indizio forte (reset a massa)', fn: "(setFault('reset-low'), document.querySelector('[data-key=vrst]').classList.contains('evidence') && document.querySelector('[data-key=vrst]').cells[1].textContent === '0,00 V')", value: true },
    { name: 'pagina: il tester dice fra cosa salta', fn: "(setFault('ok'), setProbes(3, 7), /salta fra 3,14 V e 5,86 V/.test(document.getElementById('meter-range').textContent))", value: true },
    { name: 'movimento ridotto: il numero è la forbice, 3,14…5,86 V', reducedMotion: 'reduce', fn: "(setProbes(3, 7), document.getElementById('big').textContent === '3,14…5,86 V')", value: true },
    { name: 'quiz: tabella, guasti e traccia del sano nascosti; il LED resta; tornano dopo «Verifica»', fn: "(Math.random = () => 0.2, document.getElementById('quiz').click(), window.quizFault === 'c-open' && document.getElementById('key-table').hidden && document.getElementById('fault-control').hidden && document.getElementById('scope-ghost').getAttribute('d') === '' && /sembra acceso fisso/.test(document.getElementById('observed').textContent) && (document.getElementById('verify').click(), !document.getElementById('key-table').hidden && document.getElementById('scope-ghost').getAttribute('d').length > 100))", value: true },
    { name: 'quiz: la misura col tester e quella con l’oscilloscopio finiscono nel registro', fn: "(Math.random = () => 0.2, document.getElementById('quiz').click(), setTimebase(0.000005), (li => li.length === 2 && /fra|V/.test(li[0].textContent) && /onda ferma/.test(li[1].textContent))([...document.querySelectorAll('#measurement-log li')]))", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    { name: 'condensatore secco a 50 ms/div: 101,2 ms di giro, l’immagine si aggancia lo stesso', fn: "(setFault('c-dry'), setTimebase(0.05), Math.abs(parts('c-dry').period - 0.101199) < 1e-5 && scopeFrame('c-dry').kind === 'trigger')", value: true },
    { name: 'condensatore staccato, sonda sull’alimentazione: una riga ferma, non una striscia', fn: "(setFault('c-open'), setProbes(1,7), setTimebase(0.000005), (fr => fr.kind !== 'band' && fr.flat && Math.abs(fr.level - 9) < 1e-9)(scopeFrame('c-open')))", value: true },
    { name: 'puntali invertiti sull’uscita: la traccia sotto lo zero è segnalata', fn: "(setProbes(7,4), setTimebase(0.05), /sotto lo schermo/.test(document.getElementById('scope-note').textContent))", value: true },
    { name: 'giro guidato, sano: condensatore fra 3,14 e 5,86 V, acceso 541 ms e spento 471 ms, LED 11,5 mA', fn: "(setFault('ok'), tour.open(false), tour.show(1), (r => (tour.close(), r))((s => s.length === 7 && s[1].text.includes('fra 3,14 V e 5,86 V') && s[4].amps === '11,5 mA' && s[5].amps === '541 ms' && s[5].ohms === '471 ms' && s[5].text.includes('78 kΩ × 10 µF') && typeof s[1].live === 'function' && /^[3-5],\\d\\d V$/.test(s[1].live().volts))(tour.state().steps)))", value: true },
    { name: 'giro guidato: condensatore in corto (piedino 7 a 7,85 V) contro R1 interrotta (zero tondo); R2 da 680 kΩ, giro di 9,5 s; LED girato, 7,40 V', fn: "(setFault('c-short'), tour.open(false), (a => (setFault('r1-open'), (b => (setFault('r2-wrong'), (c => (setFault('led-reversed'), (d => (tour.close(), setFault('ok'), a && b && c && d))((s => s[4].text.includes('7,40 V') && s[4].amps === '0 A')(tour.state().steps))))((s => s.length === 7 && s[5].amps === '4,78 s' && s[5].text.includes('9,5 s'))(tour.state().steps))))((s => s.length === 6 && s[2].volts === '0,00 V' && s[2].text.includes('Zero tondo'))(tour.state().steps))))((s => s.length === 6 && s[2].volts === '7,85 V' && s[2].text.includes('68 ÷ 78') && s[3].volts === '7,40 V')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.every(s => !/montato al contrario|Qui un giro dura|680 kΩ|1 µF|50 pF|In breve/.test(s.title + s.text))))", value: true },
  ],  // PWM a 12 V: 555 con potenziometro e due diodi, MOSFET, motorino 4 Ω e 10 mH che chiede 0,3 A; riferimento con simulazione a passo fisso in Python.
  'pwm.html': [
    { name: '50 %: duty 0,49969, 1235,6 Hz, motore 5,641 V e 41,1 % di velocità', fn: "(d => Math.abs(+d.duty - 0.49969) < 1e-4 && Math.abs(+d.hz - 1235.60) < 0.1 && Math.abs(+d.vavg - 5.6414) < 0.003 && Math.abs(+d.speed - 0.4112) < 0.002 && /50 %/.test(document.getElementById('big').textContent))(document.getElementById('big').dataset)", value: true },
    { name: '70 %: motore 8,116 V e 64,0 % di velocità', fn: "(setKnob(70), (d => Math.abs(+d.vavg - 8.1159) < 0.003 && Math.abs(+d.speed - 0.6404) < 0.002)(document.getElementById('big').dataset))", value: true },
    { name: '10 %: il motore resta fermo e ronza, 0,752 V di media', fn: "(setKnob(10), Math.abs(+document.getElementById('big').dataset.vavg - 0.7522) < 0.003 && +document.getElementById('big').dataset.speed === 0 && /resta fermo/.test(document.getElementById('load-line').textContent))", value: true },
    { name: 'la frequenza resta quasi ferma: 1228,2 Hz al 20 %, 1245,6 Hz al 90 %', fn: "Math.abs(pwmTiming(0.2, 10e-9).hz - 1228.2) < 0.2 && Math.abs(pwmTiming(0.9, 10e-9).hz - 1245.6) < 0.2", value: true },
    { name: 'lampadina al 50 %: 2,9906 W su 6', fn: "(setLoad('lamp'), +document.getElementById('big').dataset.power)", value: 2.9906, tol: 0.002 },
    { name: 'oscilloscopio: col motore il drain spento sta a 12,7 V, con la lampadina a 12 V', fn: "Math.abs(tracesAt(0.5, 'motor', 0.0006).drain - 12.7) < 1e-9 && tracesAt(0.5, 'lamp', 0.0006).drain === 12 && tracesAt(0.5, 'motor', 0.0001).drain < 0.02", value: true },
    { name: 'movimento ridotto: ventola ferma, pagina senza errori', reducedMotion: 'reduce', fn: "/rotate\\(37\\)/.test(document.getElementById('fan').getAttribute('transform'))", value: true },
  ],
  'pwm-faults.html': [
    { name: 'sano al 70 %: motore 8,116 V, drain 3,884, condensatore 6,098, piedino 7 8,317 (simulazione Python)', fn: "Math.abs(measure(1,6).avg - 8.1159) < 0.003 && Math.abs(measure(6,7).avg - 3.8841) < 0.003 && Math.abs(measure(3,7).avg - 6.0983) < 0.002 && Math.abs(measure(2,7).avg - 8.3168) < 0.002", value: true },
    { name: 'sano al 70 %: uscita 7,255 V, gate 7,248', fn: "Math.abs(measure(4,7).avg - 7.255) < 0.002 && Math.abs(measure(5,7).avg - 7.2478) < 0.002", value: true },
    { name: 'sano al 30 %: motore 3,187 V, condensatore 5,897, piedino 7 3,695', fn: "Math.abs(measure(1,6,'ok',0.3).avg - 3.1868) < 0.003 && Math.abs(measure(3,7,'ok',0.3).avg - 5.8969) < 0.002 && Math.abs(measure(2,7,'ok',0.3).avg - 3.6954) < 0.002", value: true },
    { name: 'la lettura iniziale: rosso 6, nero 7, 3,88 V', fn: "+document.getElementById('big').dataset.volts", value: 3.8841, tol: 0.003 },
    { name: 'cursore staccato: condensatore 0, piedino 7 a 12, uscita 10,4, motore 11,991 al massimo e muto', fn: "measure(3,7,'wiper-open').avg === 0 && measure(2,7,'wiper-open').avg === 12 && measure(4,7,'wiper-open').avg === 10.4 && Math.abs(measure(1,6,'wiper-open').avg - 11.991) < 1e-6 && motorLooks('wiper-open', 0.7) === 'full-silent' && motorLooks('wiper-open', 0.2) === 'full-silent'", value: true },
    { name: 'senza diodo al 70 %: motore fermo che ronza, 1,032 V, drain 10,968', fn: "motorLooks('diode-missing', 0.7) === 'hum' && Math.abs(measure(1,6,'diode-missing').avg - 1.0318) < 0.003 && Math.abs(measure(6,7,'diode-missing').avg - 10.9682) < 0.003", value: true },
    { name: 'senza diodo: il drain arriva a 65 V, fuori schermo a 5 V/div, dentro a 20 V/div', fn: "(setTimebase(0.00002), (a => (setRange(80), a))(scopeFrame('diode-missing').clipped) && !scopeFrame('diode-missing').clipped && Math.abs(scopeFrame('diode-missing').top - 65) < 1e-9)", value: true },
    { name: 'senza diodo al 99 %: la corrente non si ferma (0,2468 A), valanga per tutto lo spento, 88,0 % di velocità (simulazione Python)', fn: "(m => Math.abs(m.i0 - 0.2468) < 0.001 && Math.abs(m.td - state('diode-missing', 0.99).low) < 1e-12 && Math.abs(m.speed - 0.8799) < 0.001)(state('diode-missing', 0.99).motor) && Math.abs(measure(1,6,'diode-missing',0.99).avg - 10.7031) < 0.003 && /non fa in tempo a fermarsi/.test((setFault('diode-missing'), setKnob(0.99), document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'senza diodo al 70 %: la spiegazione riporta il drain vero, 10,97 V contro 3,88', fn: "(setFault('diode-missing'), /10,97 V invece di 3,88 V/.test(document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'stessi due punti: zero anche col picco della valanga', fn: "measure(6,6,'diode-missing',0.1).avg === 0 && measure(6,6,'diode-missing',0.7).avg === 0", value: true },
    { name: 'oscilloscopio sul motore senza diodo: la parte sotto lo zero è segnalata', fn: "(setFault('diode-missing'), setProbes(1,6), setTimebase(0.00002), setRange(80), scopeFrame('diode-missing').clippedLow && /sotto lo zero/.test(document.getElementById('scope-note').textContent))", value: true },
    { name: 'condensatore grosso: 124 Hz, fischio basso, motore 10,50 V, più svelto del sano', fn: "Math.abs(state('c-big', 0.7).hz - 124.06) < 0.05 && /low$/.test(motorLooks('c-big', 0.7)) && Math.abs(measure(1,6,'c-big').avg - 10.5006) < 0.003 && state('c-big', 0.7).motor.speed > state('ok', 0.7).motor.speed", value: true },
    { name: 'gate interrotto: uscita sana, gate 0, drain 12, motore fermo e muto', fn: "Math.abs(measure(4,7,'rg-open').avg - 7.255) < 0.002 && measure(5,7,'rg-open').avg === 0 && measure(6,7,'rg-open').avg === 12 && motorLooks('rg-open', 0.7) === 'dead'", value: true },
    { name: 'MOSFET in corto: uscita e gate sani, drain 3 mV, motore al massimo e muto', fn: "Math.abs(measure(5,7,'mosfet-short').avg - 7.2478) < 0.002 && Math.abs(measure(6,7,'mosfet-short').avg - 0.003) < 1e-6 && motorLooks('mosfet-short', 0.7) === 'full-silent'", value: true },
    { name: 'cursore staccato e MOSFET in corto si distinguono solo dal punto 4', fn: "Math.abs(measure(4,7,'wiper-open').avg - measure(4,7,'mosfet-short').avg) > 3 && Math.abs(measure(1,6,'wiper-open').avg - measure(1,6,'mosfet-short').avg) < 0.01", value: true },
    { name: 'il sano risponde al potenziometro, il cursore staccato no', fn: "measure(1,6,'ok',0.9).avg - measure(1,6,'ok',0.4).avg > 4 && measure(1,6,'wiper-open',0.9).avg === measure(1,6,'wiper-open',0.4).avg", value: true },
    { name: 'puntali invertiti: segno meno', fn: "measure(7,6).avg < -3.8 && measure(7,6).avg > -3.9", value: true },
    { name: 'tabella: col MOSFET in corto il drain ha la barra', fn: "(setFault('mosfet-short'), document.querySelector('[data-key=\"vdrain\"]').classList.contains('evidence') && !document.querySelector('[data-key=\"vout\"]').classList.contains('changed'))", value: true },
    { name: 'quiz: tabella, guasto e traccia sana nascosti; il motore resta descritto', fn: "(document.getElementById('quiz').click(), document.getElementById('key-table').hidden && document.getElementById('fault-control').hidden && document.getElementById('scope-ghost').getAttribute('d') === '' && /^Il motore/.test(document.getElementById('observed').textContent))", value: true },
    { name: 'quiz: una lettura per tocco del nero e per il potenziometro, poi Verifica mostra la tabella', fn: "(document.getElementById('quiz').click(), setProbes(4,7), setKnob(0.3), document.getElementById('verify').click(), document.getElementById('measurement-log').children.length === 3 && !document.getElementById('key-table').hidden)", value: true },
    { name: 'verdetto del quiz', fn: "quizVerdict('rg-open','rg-open') === 'Giusto!' && quizVerdict('ok','rg-open') === 'Non è questo.'", value: true },
    { name: 'movimento ridotto: ventola ferma all’angolo della velocità, nessun errore', reducedMotion: 'reduce', fn: "/rotate\\(58\\)/.test(document.getElementById('fan').getAttribute('transform'))", value: true },
    { name: 'a catena: diodo mancante e MOSFET in corto: misure da MOSFET in corto, ma il diodo manca', fn: "['1,6','6,7','4,7','5,7'].every(k => { const [r, b] = k.split(',').map(Number); return measure(r,b,'diode-dead').avg === measure(r,b,'mosfet-short').avg; }) && benchTest('diode','diode-dead') === 'missing' && benchTest('diode','mosfet-short') === 'ok' && benchTest('mosfet','diode-dead') === 'short' && motorLooks('diode-dead', 0.7) === 'full-silent'", value: true },
    { name: 'quiz: MOSFET in corto per il guasto a catena è «quasi»', fn: "/^Quasi/.test(quizVerdict('mosfet-short','diode-dead')) && /^Quasi/.test(quizVerdict('diode-dead','mosfet-short')) && quizVerdict('diode-missing','diode-dead') === 'Non è questo.'", value: true },
    { name: 'prova del diodo a circuito spento, nel quiz, finisce nel registro', fn: "(Math.random = () => 6.5/7, document.getElementById('quiz').click(), document.getElementById('test-diode').click(), quizFault === 'diode-dead' && /piazzole vuote/.test(document.getElementById('measurement-log').textContent))", value: true },
    { name: 'la spiegazione del guasto a catena: il nuovo MOSFET fa la stessa fine', fn: "(setFault('diode-dead'), /stessa fine/.test(document.getElementById('fault-explanation').textContent))", value: true },
    // Revisione dei guasti (2026-12-05): col condensatore da 100 nF, agli estremi della manopola la velocità non cambia
    // (motore fermo al 2 %, al massimo al 99 %): la spiegazione non deve dire «al 0 % invece del 0 %».
    { name: '100 nF agli estremi: niente «al X % invece del X %»', fn: "(setFault('c-big'), [0, 100].every(k => (setKnob(k / 100), (t => !/al (\\d+) % invece del \\1 %/.test(t) && /resta quella di prima/.test(t))(document.getElementById('fault-explanation').textContent))))", value: true },
    { name: '100 nF al 70 %: 86 % invece del 64 %, la corrente si ferma', fn: "(setFault('c-big'), setKnob(0.7), (t => /al 86 % invece del 64 %/.test(t) && /fa in tempo a fermarsi/.test(t) && /124 Hz invece di 1240/.test(t))(document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'giro guidato, sano: uscita 7,26 V = alta il 69 % a 1240 Hz, drain 3,88 V, motore 8,12 V al 64 %, 560 e 246 µs', fn: "(setFault('ok'), setKnob(.7), tour.open(false), tour.show(4), (r => (tour.close(), setProbes(6, 7), r))((s => s.length === 7 && s[1].volts === '7,26 V' && s[1].amps === '1240 Hz' && s[1].ohms === '69 %' && s[3].volts === '3,88 V' && s[4].volts === '8,12 V' && s[4].ohms === '64 %' && s[5].amps === '560 µs' && s[5].ohms === '246 µs' && !s[3].text.includes('Da sano') && /8,12\\s*V/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato: senza diodo il drain sale a 10,97 V e il motore ronza; MOSFET in corto, gate con l’onda; cursore staccato, uscita ferma', fn: "(setFault('diode-missing'), tour.open(false), (a => (setFault('mosfet-short'), (b => (setFault('wiper-open'), (c => (setFault('ok'), setKnob(.2), (d => (tour.close(), setKnob(.7), a && b && c && d))((s => s[3].volts === '10,03 V' && !s[3].text.includes('Da sano'))(tour.state().steps))))((s => s.length === 6 && s[1].volts === '10,40 V' && s[1].ohms === '100 %' && s[3].text.includes('è il comando che non pulsa'))(tour.state().steps))))((s => s[3].volts === '0,00 V' && s[3].text.includes('non obbedisce'))(tour.state().steps))))((s => s[3].volts === '10,97 V' && s[3].text.includes('3,88 V') && s[4].text.includes('ronza'))(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.every(s => !/100 nF|La corrente media è|In breve|si carica attraverso/.test(s.title + s.text))))", value: true },
  ],
  // Operazionale, scheda: LM358 a 12 V, uscita fra 5 mV e 10,5 V. Conti a mano:
  //   comparatore, meno a 12 × 10 ÷ 40 = 3 V: sensore 3,01 V → 10,5 V e LED con (10,5 − 2) ÷ 1 kΩ = 8,5 mA;
  //   2,50 V → 5 mV; 3,00005 V → 100 000 × 50 µV = 5 V, la zona lineare è larga un decimo di millivolt;
  //   amplificatore, Rf 47 kΩ, picco 0,2 V su 1 V: guadagno 5,7, uscita fra 4,56 e 6,84 V, 2,28 V picco-picco;
  //   Rf 100 kΩ: guadagno 11, vorrebbe 13,2 V, tagliata a 10,5 V, in basso 8,8 V (1,7 V picco-picco).
  'op-amp.html': [
    { name: 'comparatore: 3,01 V → 10,5 V, LED a 8,5 mA', fn: `(${setRange('sensor', '3.01')}, (d => Math.abs(+d.volts - 10.5) < 1e-9 && d.led === 'true' && Math.abs(+d.iled - 0.0085) < 1e-9 && /10,50 V/.test(document.getElementById('big').textContent))(document.getElementById('big').dataset))`, value: true },
    { name: 'comparatore: 2,50 V → 5 mV, LED spento', fn: `(${setRange('sensor', '2.5')}, (d => Math.abs(+d.volts - 0.005) < 1e-9 && d.led === 'false')(document.getElementById('big').dataset))`, value: true },
    { name: 'comparatore: 50 µV sopra la soglia → 5 V, a metà', fn: "comparator(3.00005).vout", value: 5, tol: 1e-6 },
    { name: 'amplificatore: guadagno 5,7, uscita fra 4,56 e 6,84 V', fn: "(setMode('amplifier'), (d => Math.abs(+d.gain - 5.7) < 1e-9 && Math.abs(+d.min - 4.56) < 1e-9 && Math.abs(+d.max - 6.84) < 1e-9 && Math.abs(+d.volts - 2.28) < 1e-9 && d.clipped === 'false')(document.getElementById('big').dataset))", value: true },
    { name: 'amplificatore: Rf 100 kΩ → guadagno 11, tagliata a 10,5 V', fn: `(setMode('amplifier'), ${setRange('rf', 100)}, (d => Math.abs(+d.gain - 11) < 1e-9 && Math.abs(+d.max - 10.5) < 1e-9 && Math.abs(+d.min - 8.8) < 1e-9 && d.clipped === 'true' && /Tagliata in alto/.test(document.getElementById('state').textContent))(document.getElementById('big').dataset))`, value: true },
    { name: 'amplificatore: Rf 0 e picco 1 V → guadagno 1, da 5 mV a 2 V', fn: "(a => a.gain === 1 && Math.abs(a.min - 0.005) < 1e-9 && Math.abs(a.max - 2) < 1e-9)(amplifier(0, 1))", value: true },
    { name: 'oscilloscopio: la traccia d’uscita tocca 6,84 V sulla scala 0–12 V', fn: "(setMode('amplifier'), (d => d.match(/L/g).length === 199 && Math.min(...d.match(/[\\d.]+ ([\\d.]+)/g).map(p => +p.split(' ')[1])) === +(172 - 6.84 / 12 * 152).toFixed(1))(document.getElementById('trace-out').getAttribute('d')))", value: true },
    { name: 'movimento ridotto: le penne stanno ferme in fondo alla traccia', reducedMotion: 'reduce', fn: "(setMode('amplifier'), document.getElementById('pen-out').getAttribute('cx') === '310.0')", value: true },
  ],
  // Laboratorio dell'operazionale: LM358 (A 100 000, uscita 10 Ω, fino a 12 − 1,5 V, giù a 5 mV, 30 nA che escono
  // dagli ingressi, 17 kΩ di consumo), generatore 1 V + 0,2 V a 1 kHz con 50 Ω, 100 kΩ sul più, Rg 10 kΩ, Rf 47 kΩ
  // (sbagliata 22 kΩ), carico 10 kΩ. Riferimento in Python (analisi nodale, tester 10 MΩ, media di 200 istanti;
  // oscilloscopio 1 MΩ), controllato a mano sul sano: 5,7 × 0,9995 − 30 nA × 47 kΩ = 5,6957, meno il guadagno finito:
  //   sano: 8 → 12,0000, generatore 0,9995, più 0,9995, uscita 5,6954, fra + e − 0,0001; uscita 2,2787 Vpp;
  //   Rf aperta: uscita 10,4895 (10,5 × 10 000 ÷ 10 010), meno 0,0003, fra + e − 0,9982;
  //   Rg aperta: uscita 0,9981, 0,3998 Vpp; Rf 22 kΩ: uscita 3,1976, 1,2793 Vpp;
  //   senza alimentazione: 8 → 0, uscita 0, fra + e − 0,9986; ingresso staccato: generatore 1,0000, più 0,0030, uscita 0,0157.
  'op-amp-faults.html': [
    { name: 'sano: uscita 5,6954 V, il meno segue il più', fn: "Math.abs(measure(5, 6, 'ok') - 5.6954) < 0.0002 && Math.abs(measure(3, 4, 'ok')) < 0.0005 && Math.abs(measure(1, 6, 'ok') - 12) < 0.001", value: true },
    { name: 'sano: oscilloscopio sull’uscita, 2,2787 V picco-picco a 1 kHz', fn: "(setProbes(5, 6), Math.abs(+document.getElementById('pp').dataset.volts - 2.2787) < 0.0005 && document.getElementById('freq').dataset.hz === '1000')", value: true },
    { name: 'Rf aperta: uscita incollata a 10,4895 V, fra + e − 0,9982 V', fn: "Math.abs(measure(5, 6, 'rf-open') - 10.4895) < 0.0005 && Math.abs(measure(3, 4, 'rf-open') - 0.9982) < 0.0005 && Math.abs(measure(4, 6, 'rf-open')) < 0.001", value: true },
    { name: 'Rf aperta: l’uscita è piatta', fn: "(s => Math.max(...s) - Math.min(...s) < 1e-6)(scopeTrace(5, 'rf-open'))", value: true },
    { name: 'Rg aperta: guadagno 1, uscita 0,9981 V e 0,3998 Vpp', fn: "Math.abs(measure(5, 6, 'rg-open') - 0.9981) < 0.0005 && (s => Math.abs(Math.max(...s) - Math.min(...s) - 0.3998) < 0.0005)(scopeTrace(5, 'rg-open'))", value: true },
    { name: 'Rf 22 kΩ: uscita 3,1976 V e 1,2793 Vpp, il meno segue il più', fn: "Math.abs(measure(5, 6, 'rf-wrong') - 3.1976) < 0.0005 && (s => Math.abs(Math.max(...s) - Math.min(...s) - 1.2793) < 0.0005)(scopeTrace(5, 'rf-wrong')) && Math.abs(measure(3, 4, 'rf-wrong')) < 0.0005", value: true },
    { name: 'senza alimentazione: piedino 8 e uscita a zero, il segnale c’è sul più', fn: "Math.abs(measure(1, 6, 'no-supply')) < 0.001 && Math.abs(measure(5, 6, 'no-supply')) < 0.001 && (s => Math.abs(Math.max(...s) - Math.min(...s) - 0.3998) < 0.0005)(scopeTrace(3, 'no-supply'))", value: true },
    { name: 'ingresso staccato: l’onda c’è sul 2 e non sul 3, uscita 16 mV', fn: "Math.abs(measure(3, 6, 'input-open') - 0.0030) < 0.0002 && Math.abs(measure(5, 6, 'input-open') - 0.0157) < 0.0005 && Math.abs(measure(2, 6, 'input-open') - 1) < 0.0005 && (s => Math.max(...s) - Math.min(...s) > 0.39)(scopeTrace(2, 'input-open')) && (s => Math.max(...s) - Math.min(...s) < 1e-4)(scopeTrace(3, 'input-open'))", value: true },
    { name: 'pagina: tabella, Rf aperta, uscita e fra + e − evidenziate, alimentazione no', fn: "(setFault('rf-open'), document.querySelector('[data-key=vout]').classList.contains('evidence') && document.querySelector('[data-key=vdiff]').classList.contains('evidence') && !document.querySelector('[data-key=vsup]').classList.contains('changed'))", value: true },
    { name: 'pagina: il segno del guasto si vede fuori dal quiz', fn: "(setFault('input-open'), document.getElementById('connector-link').hasAttribute('hidden')) && (setFault('rf-open'), !document.getElementById('rf-cut').hasAttribute('hidden'))", value: true },
    { name: 'quiz: niente segni del guasto né traccia del sano; tornano dopo «Verifica»', fn: "(Math.random = () => 2.5 / 6, document.getElementById('quiz').click(), window.quizFault === 'rg-open' && document.getElementById('rg-cut').hasAttribute('hidden') && document.getElementById('scope-ghost').getAttribute('d') === '' && document.getElementById('key-table').hidden && /strumenti/.test(document.getElementById('observed').textContent) && (document.getElementById('verify').click(), !document.getElementById('rg-cut').hasAttribute('hidden') && document.getElementById('scope-ghost').getAttribute('d').length > 100))", value: true },
    { name: 'quiz: Rf 22 kΩ non si legge sull’etichetta finché non si verifica', fn: "(Math.random = () => 3.5 / 6, document.getElementById('quiz').click(), window.quizFault === 'rf-wrong' && /47 kΩ/.test(document.getElementById('rf-label').textContent) && (document.getElementById('verify').click(), /22 kΩ/.test(document.getElementById('rf-label').textContent)))", value: true },
    { name: 'quiz: ogni misura riporta anche l’oscilloscopio', fn: "(document.getElementById('quiz').click(), window.setProbes(3, 6), document.querySelectorAll('#measurement-log li').length === 2 && /oscilloscopio sul 3/.test(document.getElementById('measurement-log').textContent))", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    { name: 'giro guidato, sano: zero fra più e meno, sul meno il 17,5 % dell’uscita, uscita 5,70 V e 2,28 V picco-picco, × 5,7', fn: "(setFault('ok'), tour.open(false), tour.show(3), (r => (tour.close(), setProbes(5, 6), r))((s => s.length === 7 && s[3].volts === '0,00 V' && s[4].text.includes('17,5 %') && s[5].volts === '5,70 V' && s[5].amps === '2,28 V' && s[5].ohms === '× 5,7' && /0,00\\s*V/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato: Rf interrotta, 1,00 V fra gli ingressi e uscita incollata a 10,49 V; Rf da 22 kΩ, × 3,2; Rg interrotta, × 1', fn: "(setFault('rf-open'), tour.open(false), (a => (setFault('rf-wrong'), (b => (setFault('rg-open'), (c => (tour.close(), setFault('ok'), a && b && c))((s => s[5].ohms === '× 1' && s[5].amps === '0,400 V' && s[4].text.includes('torna tutta'))(tour.state().steps))))((s => s[5].ohms === '× 3,2' && s[5].text.includes('22 kΩ') && s[3].volts === '0,00 V')(tour.state().steps))))((s => s[3].volts === '1,00 V' && s[5].volts === '10,49 V' && s[5].ohms === '—' && s[5].amps === '0 V')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 6 && tour.state().steps.every(s => !/È Rg|Rf vale|la fetta è il|torna tutta, non una fetta\\.$|In breve/.test(s.title + s.text))))", value: true },
  ],
  // Quarzo: conti a parte (Python, oscillatore Pierce con 74HCU04): gm 8 mA/V, quarzo 16 MHz (15 fF, 5 pF, 40 Ω)
  // tarato per 16 pF, 5 pF di piedini per lato, 2,5 pF fra i lati; parte se gm/(ω²·C1·C2) ≥ 2 × 40 Ω.
  'crystal.html': [
    { name: '22 pF: 16,0000 MHz, 0 ppm, margine 27,15, parte in 190,7 µs (90 % dell’ampiezza, conto a mano: τ = 12,615 µs, τ·ln(9·(4,0758 V ÷ 10 µV − 1)))', fn: "(r => Math.abs(r.freq - 16e6) < 1e-3 && Math.abs(r.ppm) < 1e-9 && Math.abs(r.margin - 27.1458) < 0.001 && Math.abs(r.tStart - 190.674e-6) < 0.05e-6)(model(22))", value: true },
    { name: 'lo scarto coi condensatori: 0 → +392,86, 10 → +142,86, 33 → −74,12, 68 → −186,69 ppm', fn: "[[0, 392.857], [10, 142.857], [33, -74.12], [68, -186.688]].every(([c, p]) => Math.abs(model(c).ppm - p) < 0.01)", value: true },
    { name: '220 pF: margine 0,391, non parte', fn: "(r => !r.running && Math.abs(r.margin - 0.3909) < 0.0005 && r.vppIn === 0)(model(220))", value: true },
    { name: 'sonda ×1 su 22 pF: parte (margine 5,77), −105,18 ppm; su 68 pF lo ferma (1,567)', fn: "(a => (b => a.running && Math.abs(a.margin - 5.771) < 0.001 && Math.abs(a.ppm + 105.18) < 0.01 && !b.running && Math.abs(b.margin - 1.567) < 0.001)(model(68, 'x1')))(model(22, 'x1'))", value: true },
    { name: 'sonda ×10 su 22 pF: −37,38 ppm, 3,932 V picco-picco', fn: "(r => Math.abs(r.ppm + 37.38) < 0.01 && Math.abs(r.vppIn - 3.9317) < 0.0005)(model(22, 'x10'))", value: true },
    { name: 'pagina: 68 pF con la ×10 → 15,9969 MHz, −197 ppm, 1,64 V', fn: "(setCap(68), setProbe('x10'), document.getElementById('big').textContent === '15,9969 MHz' && /−197 ppm/.test(document.getElementById('ppm').textContent) && /1,64 V/.test(document.getElementById('amplitude').textContent))", value: true },
    { name: 'pagina: 220 pF → «fermo», niente partenza', fn: "(setCap(220), document.getElementById('big').textContent === 'fermo' && document.getElementById('big').dataset.running === 'false' && document.getElementById('start').textContent === 'non parte')", value: true },
    { name: 'grafico: non parte da 94,5 pF senza sonda, da 89 con la ×10, da 56,5 con la ×1', fn: "['none', 'x10', 'x1'].map(p => (setProbe(p), document.getElementById('stop-zone').dataset.pf)).join() === '94.5,89,56.5'", value: true },
    { name: 'grafico: a 22 pF il punto sta sullo zero', fn: "(setCap(22), setProbe('none'), Math.abs(+document.getElementById('graph-point').getAttribute('cy') - 110) < 0.05)", value: true },
    { name: 'accensione, movimento ridotto: la fascia è subito tutta, fino a 3,4 ms con 68 pF e la ×10', reducedMotion: 'reduce', fn: "(setCap(68), setProbe('x10'), document.getElementById('power').click(), document.getElementById('start-pen').getAttribute('cx') === '310.0' && document.getElementById('start-end').textContent === '3,4 ms')", value: true },
    { name: 'la partenza scritta coincide con la curva: all’istante dichiarato l’inviluppo è al 90 %', fn: "(r => Math.abs(r.vppIn / (1 + (r.vppIn / 1e-5 - 1) * Math.exp(-r.tStart / r.tau)) / r.vppIn - 0.9) < 1e-9)(model(22))", value: true },
  ],
  'crystal-faults.html': [
    { name: 'sano, tester: +5 V, XIN 2,4881 V (il tester pesa), XOUT e CLK 2,50 V', fn: "Math.abs(measure(1, 5) - 5) < 1e-9 && Math.abs(measure(2, 5) - 2.4881) < 0.0002 && Math.abs(measure(3, 5) - 2.5) < 0.0002 && Math.abs(measure(4, 5) - 2.5) < 0.0002", value: true },
    { name: 'quarzo morto: il tester legge come il sano (entro 1 mV)', fn: "[2, 3, 4].every(n => Math.abs(measure(n, 5, 'crystal-dead') - measure(n, 5, 'ok')) < 0.001)", value: true },
    { name: 'quarzo morto: l’oscilloscopio è piatto dappertutto', fn: "[2, 3, 4].every(n => (s => !s.running && s.vpp === 0 && s.freq === null && Math.max(...s.samples) - Math.min(...s.samples) < 1e-9)(scopeRead('crystal-dead', n, 'x10')))", value: true },
    { name: 'resistenza aperta: XIN 0 V, XOUT 5 V, CLK 0 V; XIN verso il + legge 0 (lo tira il tester)', fn: "Math.abs(measure(2, 5, 'rf-open')) < 0.001 && Math.abs(measure(3, 5, 'rf-open') - 5) < 0.001 && Math.abs(measure(4, 5, 'rf-open')) < 0.001 && Math.abs(measure(2, 1, 'rf-open')) < 0.001", value: true },
    { name: 'sano, sonda ×10 su CLK: 16,0000 MHz, 0 ppm, media 2,50 V', fn: "(s => s.running && Math.abs(s.freq - 16e6) < 1e-3 && Math.abs(s.ppm) < 1e-9 && Math.abs(s.mean - 2.5) < 1e-4 && s.vpp > 4.9)(scopeRead('ok', 4, 'x10'))", value: true },
    { name: 'sano, sonda ×10 su XIN: 3,932 V picco-picco, −37,38 ppm; ×1: 2,875 V, −105,18 ppm, media 2,3345 V', fn: "(a => (b => Math.abs(a.vpp - 3.9317) < 0.0005 && Math.abs(a.ppm + 37.38) < 0.01 && Math.abs(b.vpp - 2.8752) < 0.0005 && Math.abs(b.ppm + 105.18) < 0.01 && Math.abs(b.mean - 2.3345) < 0.0005)(scopeRead('ok', 2, 'x1')))(scopeRead('ok', 2, 'x10'))", value: true },
    { name: '68 pF: su CLK 15,9970 MHz (−186,69 ppm); su XIN 1,641 V con la ×10, fermo con la ×1', fn: "(c => (a => (b => c.running && Math.abs(c.ppm + 186.688) < 0.01 && Math.abs(a.vpp - 1.6407) < 0.0005 && !b.running)(scopeRead('caps-big', 2, 'x1')))(scopeRead('caps-big', 2, 'x10')))(scopeRead('caps-big', 4, 'x10'))", value: true },
    { name: 'condensatori mancanti: su CLK +392,86 ppm, 16,0063 MHz', fn: "(s => s.running && Math.abs(s.ppm - 392.857) < 0.01 && Math.abs(s.freq / 1e6 - 16.00629) < 0.00002)(scopeRead('caps-missing', 4, 'x10'))", value: true },
    { name: 'pagina: 68 pF, la ×1 su XIN spegne il LED; tornando alla ×10 si riaccende', fn: "(setFault('caps-big'), setScope(2, 'x1'), document.getElementById('observed').dataset.running === 'false' && /spento/.test(document.getElementById('observed').textContent) && (setScope(2, 'x10'), document.getElementById('observed').dataset.running === 'true'))", value: true },
    { name: 'pagina: lettura dell’oscilloscopio sul 4 col sano: 16,0000 MHz e 0 ppm', fn: "(setFault('ok'), setScope(4, 'x10'), document.getElementById('freq').textContent === '16,0000 MHz' && document.getElementById('ppm').textContent === '0 ppm')", value: true },
    { name: 'tabella: condensatori mancanti → frequenza su CLK indizio forte; il sano non cambia niente', fn: "(setFault('caps-missing'), document.querySelector('[data-key=fclk]').classList.contains('evidence')) && (setFault('ok'), document.querySelectorAll('#key-table tr.changed').length === 0)", value: true },
    { name: 'tabella: resistenza aperta → XIN e XOUT indizi forti', fn: "(setFault('rf-open'), ['vin', 'vout'].every(k => document.querySelector(`[data-key=${k}]`).classList.contains('evidence')))", value: true },
    { name: 'quiz: valori dei condensatori, crepa, traccia del sano e tabella tacciono; tornano dopo «Verifica»', fn: "(Math.random = () => 2.5 / 5, document.getElementById('quiz').click(), window.quizFault === 'caps-big' && document.getElementById('c1-label').textContent === '22 pF' && document.getElementById('scope-ghost').getAttribute('d') === '' && document.getElementById('key-table').hidden && document.getElementById('fault-control').hidden && (document.getElementById('verify').click(), document.getElementById('c1-label').textContent === '68 pF' && document.getElementById('scope-ghost').getAttribute('d').length > 100 && !document.getElementById('key-table').hidden))", value: true },
    { name: 'quiz: il quarzo morto non mostra la crepa finché non si verifica', fn: "(Math.random = () => 1.5 / 5, document.getElementById('quiz').click(), window.quizFault === 'crystal-dead' && document.getElementById('xtal-crack').hasAttribute('hidden') && (document.getElementById('verify').click(), !document.getElementById('xtal-crack').hasAttribute('hidden')))", value: true },
    { name: 'quiz: spostare la sonda è una misura, col suo nome e la lettura', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), setScope(2, 'x1'), (li => li.length === 2 && /Sonda ×1 sul 2: 2,88 V picco-picco, 15,9983 MHz/.test(li[1].textContent))(document.querySelectorAll('#measurement-log li')))", value: true },
    { name: 'quiz: il LED resta, è quello che si vede al banco', fn: "(Math.random = () => 1.5 / 5, document.getElementById('quiz').click(), /spento/.test(document.getElementById('observed').textContent))", value: true },
    { name: 'movimento ridotto: col clock il LED resta acceso fermo', reducedMotion: 'reduce', fn: "(setFault('ok'), getComputedStyle(document.getElementById('led-glow')).animationName === 'none' && Math.abs(+getComputedStyle(document.getElementById('led-glow')).opacity - 0.55) < 0.01)", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    // Revisione dei guasti (2026-12-05): coi 68 pF la spiegazione citava solo l'ampiezza senza strumenti (2,03 V) mentre
    // oscilloscopio e tabella, con la sonda ×10 su XIN, mostrano 1,64 V (da sano 3,93): ora dice tutte e due, coi numeri di scopeRead.
    { name: '68 pF: la spiegazione dà l’ampiezza senza strumenti e quella con la sonda ×10, uguale alla tabella', fn: "(setFault('caps-big'), (t => /senza strumenti attaccati 2,03 V/.test(t) && t.includes(scopeRead('caps-big', 2, 'x10').vpp.toFixed(2).replace('.', ',') + ' invece di ' + scopeRead('ok', 2, 'x10').vpp.toFixed(2).replace('.', ',')) && /1,64 invece di 3,93/.test(t))(document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'giro guidato, sano: 2,49 V su XIN con 3,93 V picco-picco, CLK a 0 ppm, con la ×1 regge a −105 ppm', fn: "(setFault('ok'), tour.open(false), tour.show(3), (r => (tour.close(), setScope(4, 'x10'), r))((s => s.length === 5 && s[0].volts === '2,49 V' && s[0].amps === '3,93 V' && s[2].ohms === '0 ppm' && s[3].ohms === '−105 ppm' && s[3].text.includes('Qui regge') && s[3].text.includes('27,1 volte'))(tour.state().steps)))", value: true },
    { name: 'giro guidato: 68 pF, −187 ppm e la ×1 lo ferma; quarzo morto, 2,49 V ma riga piatta; 1 MΩ aperta, XIN a zero e XOUT a 5 V', fn: "(setFault('caps-big'), tour.open(false), (a => (setFault('crystal-dead'), (b => (setFault('rf-open'), (c => (tour.close(), setFault('ok'), a && b && c))((s => s[0].volts === '0,00 V' && s[1].volts === '5,00 V' && s[0].text.includes('il tester basta'))(tour.state().steps))))((s => s[0].volts === '2,49 V' && s[0].amps === '0,00 V' && s[2].text.includes('riga piatta'))(tour.state().steps))))((s => s[2].ohms === '−187 ppm' && s[3].amps === '0,00 V' && s[3].text.includes('basta a fermarlo'))(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 4 && tour.state().steps.every(s => !/Margine|68 pF|incrinato|In breve/.test(s.title + s.text))))", value: true },
  ],
  // Sezione 4: buzzer e altoparlante. Conti a parte in Python (5 V, 47 Ω, transistor acceso 1 Ω; attivo ≈ 200 Ω,
  // passivo 16 Ω, altoparlante 7 Ω in continua; passivo risonante a 2,7 kHz con Q 4, altoparlante passa-alto a 350 Hz, Q 0,7).
  'buzzer-speaker.html': [
    { name: 'attivo in continua: 5 ÷ (47 + 200 + 1) = 20,16 mA, fischia', fn: "(document.querySelector('[data-part=active]').click(), document.querySelector('[data-drive=dc]').click(), (d => Math.abs(+d.amps - 0.020161) < 2e-6 && d.sound === 'beep' && /20,2\\s*mA/.test(document.getElementById('big').textContent))(document.getElementById('big').dataset))", value: true },
    { name: 'attivo girato: muto, ≈ 50 µA (5 ÷ 100 048 Ω)', fn: "(document.querySelector('[data-part=active]').click(), (f => { f.checked = true; f.dispatchEvent(new Event('change')); })(document.getElementById('flip')), (d => d.sound === 'silent' && Math.abs(+d.amps - 4.99760e-5) < 1e-9)(document.getElementById('big').dataset))", value: true },
    { name: 'passivo a 2,7 kHz: media 39,06 mA, volume pieno', fn: `(document.querySelector('[data-part=passive]').click(), document.querySelector('[data-drive=square]').click(), ${setRange('freq', 11)}, (d => Math.abs(+d.amps - 0.0390625) < 1e-7 && Math.abs(+d.level - 1) < 1e-9 && d.sound === 'tone')(document.getElementById('big').dataset))`, value: true },
    { name: 'passivo a 1 kHz: lontano dalla sua nota, livello 0,1067', fn: "model('passive', 'square', 1000).level", value: 0.10670, tol: 0.00005 },
    { name: 'altoparlante a 1 kHz: livello 0,9901, media 45,45 mA', fn: "(m => Math.abs(m.level - 0.99014) < 5e-5 && Math.abs(m.iavg - 0.0454545) < 1e-7)(model('speaker', 'square', 1000))", value: true },
    { name: 'altoparlante a 200 Hz: livello 0,3085; il punto del grafico sta sulla curva', fn: `(document.querySelector('[data-part=speaker]').click(), document.querySelector('[data-drive=square]').click(), ${setRange('freq', 2)}, (p => Math.abs(+p.getAttribute('cx') - 89.8) < 0.06 && Math.abs(+p.getAttribute('cy') - 144.5) < 0.06)(document.getElementById('graph-point')) && Math.abs(model('speaker', 'square', 200).level - 0.30855) < 5e-5)`, value: true },
    { name: 'altoparlante in continua: clic; la 47 Ω scalda 0,39 W, l’avviso c’è', fn: "(document.querySelector('[data-part=speaker]').click(), document.querySelector('[data-drive=dc]').click(), document.getElementById('big').dataset.sound === 'click' && Math.abs(model('speaker', 'dc').resistorWatts - 0.38843) < 5e-5 && /non basta/.test(document.getElementById('calculation').textContent))", value: true },
    { name: 'attivo con l’onda: suona sporco, non pulito', fn: "model('active', 'square', 1000).sound === 'rough' && model('active', 'dc').sound === 'beep'", value: true },
  ],
  'buzzer-speaker-faults.html': [
    { name: 'sano: collettore di Q2, media 2,545 V', fn: "measure(4, 6, 'ok', true)", value: 2.54544, tol: 0.0003 },
    { name: 'sano: altoparlante 0,318 V, 47 Ω 2,136 V, collettore di Q1 0,025 V', fn: "Math.abs(measure(3, 4, 'ok', true) - 0.31818) < 3e-4 && Math.abs(measure(1, 3, 'ok', true) - 2.13636) < 3e-4 && Math.abs(measure(2, 6, 'ok', true) - 0.02488) < 3e-4", value: true },
    { name: 'bobina interrotta: Q2 a 0,025 V invece di 2,545; spento 0,050 invece di 5', fn: "Math.abs(measure(4, 6, 'speaker-open', true) - 0.02478) < 3e-4 && Math.abs(measure(4, 6, 'speaker-open', false) - 0.04955) < 3e-4 && Math.abs(measure(1, 3, 'speaker-open', true)) < 1e-3", value: true },
    { name: 'buzzer passivo: Q1 0,294 V; tolto misura 16 Ω', fn: "Math.abs(measure(2, 6, 'passive-buzzer', true) - 0.29412) < 3e-4 && benchOhms('buzzer', 'passive-buzzer') === 16 && Number.isNaN(benchOhms('buzzer', 'ok'))", value: true },
    { name: 'buzzer girato, comando spento: Q1 a 4,95 V invece di 5; niente indizio forte inventato', fn: "Math.abs(measure(2, 6, 'buzzer-reversed', false) - 4.95050) < 3e-4", value: true },
    { name: 'buzzer girato: i 5 V ci sono, ma è muto', fn: "Math.abs(measure(1, 2, 'buzzer-reversed', true) - 4.99995) < 3e-4 && soundOf('buzzer-reversed').buzzer === 'silent' && soundOf('ok').buzzer === 'beep'", value: true },
    { name: 'generatore fermo: punto 5 a 5 V, Q2 0,091 V, 47 Ω 4,273 V', fn: "Math.abs(measure(5, 6, 'generator-stuck', true) - 5) < 1e-6 && Math.abs(measure(4, 6, 'generator-stuck', true) - 0.09091) < 3e-4 && Math.abs(measure(1, 3, 'generator-stuck', true) - 4.27272) < 3e-4", value: true },
    { name: 'cono bloccato: tensioni uguali al sano, 7 Ω, suono soffocato', fn: "[[1,2],[2,6],[1,3],[3,4],[4,6],[5,6]].every(([r,b]) => [true,false].every(on => Math.abs(measure(r, b, 'cone-blocked', on) - measure(r, b, 'ok', on)) < 1e-12)) && benchOhms('speaker', 'cone-blocked') === 7 && soundOf('cone-blocked').speaker === 'muffled'", value: true },
    { name: 'bobina interrotta: tolta misura OL', fn: "benchOhms('speaker', 'speaker-open') === Infinity", value: true },
    { name: 'oscilloscopio sul 4, sano: da 0,091 V a 5 V, col colpo a 5,85 V', fn: "(tr => { const vs = tr.map(p => p[1]); return Math.abs(Math.min(...vs) - 0.09091) < 3e-4 && Math.abs(Math.max(...vs) - 5.84997) < 3e-4; })(scopeTrace('ok', true, 4))", value: true },
    { name: 'oscilloscopio sul 4, bobina interrotta: niente colpo, riga quasi a zero', fn: "Math.max(...scopeTrace('speaker-open', true, 4).map(p => p[1])) < 0.06", value: true },
    { name: 'pagina: generatore fermo, oscilloscopio sul 5: riga piatta a 5 V, niente frequenza', fn: "(setFault('generator-stuck'), setScopePoint(5), document.getElementById('scope-freq').textContent === '—' && Math.abs(+document.getElementById('scope-max').dataset.volts - 5) < 1e-6 && Math.abs(+document.getElementById('scope-min').dataset.volts - 5) < 1e-6)", value: true },
    { name: 'pagina: bobina interrotta, rosso 4 nero 6 → 0,02 V mostrati', fn: "(setFault('speaker-open'), setProbes(4, 6), Math.abs(+document.getElementById('big').dataset.volts - 0.02478) < 3e-4 && /0,02\\s*V/.test(document.getElementById('big').textContent))", value: true },
    { name: 'pagina: tabella, generatore fermo, riga del generatore evidenziata', fn: "(setFault('generator-stuck'), document.querySelector('[data-key=vgen]').classList.contains('evidence') && !document.querySelector('[data-key=vbz]').classList.contains('changed'))", value: true },
    { name: 'pagina: passivo, riaccendi il comando: «clic» nella riga di quello che si sente', fn: "(setFault('passive-buzzer'), setCommand(false), setCommand(true), /Al comando: clic/.test(document.getElementById('observed').textContent))", value: true },
    { name: 'quiz: frecce, traccia del sano, tabella e correnti spariscono; restano suono e strumenti; tornano dopo «Verifica»', fn: "(Math.random = () => 0, document.getElementById('quiz').click(), (gs => gs.every(g => g.style.opacity === '0') && document.getElementById('scope-ghost').getAttribute('d') === '' && document.getElementById('key-table').hidden && document.getElementById('current-reading').hidden && /fischia/.test(document.getElementById('observed').textContent) && (document.getElementById('verify').click(), gs.some(g => g.style.opacity === '1') && document.getElementById('scope-ghost').getAttribute('d') !== '' && !document.getElementById('key-table').hidden))([document.getElementById('bz-arrows'), document.getElementById('spk-arrows')]))", value: true },
    { name: 'quiz: le prove al banco finiscono nel registro', fn: "(document.getElementById('quiz').click(), runBench('cone'), [...document.querySelectorAll('#measurement-log li')].some(li => /Al banco: Il cono/.test(li.textContent)))", value: true },
    { name: 'pagina: indovina il guasto pesca un guasto', fn: "(document.getElementById('quiz').click(), typeof window.quizFault === 'string' && window.quizFault.length > 1)", value: true },
    { name: 'oscilloscopio sul collettore: il tempo va solo avanti, e il colpo dura il suo plateau', fn: "['ok','cone-blocked','buzzer-reversed','passive-buzzer'].every(f => (pts => pts.every((q, k) => k === 0 || q[0] >= pts[k - 1][0]))(scopeTrace(f, true, 4)))", value: true },
    // Revisione dei guasti (2026-12-05): a comando spento la spiegazione del buzzer al contrario diceva «Q1 è acceso» e
    // «il buzzer ha i 5 V ai capi», mentre la tabella mostra 0 V sul buzzer. Sul collettore il tester (10 MΩ) fa partitore
    // coi 100 kΩ del buzzer al contrario: 5 × 10 ÷ 10,1 = 4,95 V. Cono bloccato: a comando spento non c'è nessun ronzio.
    { name: 'buzzer al contrario, comando spento: collettore di Q1 a 4,95 V (partitore col tester)', fn: "measure(2, 6, 'buzzer-reversed', false)", value: 5 * 10 / 10.1, tol: 0.005 },
    { name: 'buzzer al contrario, comando spento: la spiegazione non dice «Q1 è acceso»', fn: "(setFault('buzzer-reversed'), setCommand(false), (t => /Comando spento/.test(t) && /4,95 V invece di 5,00 V/.test(t) && !/Q1 è acceso/.test(t))(document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'cono bloccato, comando spento: niente ronzio nella spiegazione', fn: "(setFault('cone-blocked'), setCommand(false), (t => /Comando spento/.test(t) && !/fa solo un ronzio/.test(t))(document.getElementById('fault-explanation').textContent)) && (setCommand(true), /ronzio debole/.test(document.getElementById('fault-explanation').textContent))", value: true },
    { name: 'giro guidato, sano: generatore 2,50 V di media, buzzer 24,9 mA, 47 Ω con 2,14 V (4,27 a Q2 chiuso), Q2 2,55 V', fn: "(setFault('ok'), setCommand(true), tour.open(false), tour.show(3), (r => (tour.close(), setProbes(4, 6), r))((s => s.length === 7 && s[0].volts === '2,50 V' && s[1].amps === '24,9 mA' && s[3].volts === '2,14 V' && s[3].text.includes('4,27 V') && s[5].volts === '2,55 V' && /2,14\\s*V/.test(document.getElementById('big').textContent))(tour.state().steps)))", value: true },
    { name: 'giro guidato: buzzer passivo, 0,29 V su Q1 e 294 mA; bobina interrotta, 2,50 V sull’altoparlante; generatore fermo, 0,39 W sulla 47 Ω; comando spento', fn: "(setFault('passive-buzzer'), tour.open(false), (a => (setFault('speaker-open'), (b => (setFault('generator-stuck'), (c => (setFault('ok'), setCommand(false), (d => (tour.close(), setCommand(true), a && b && c && d))((s => s[0].volts === '0,00 V' && s[0].text.includes('accendilo') && s[5].volts === '5,00 V')(tour.state().steps))))((s => s[0].ohms === '0 Hz' && s[3].volts === '4,27 V' && s[3].text.includes('0,39 W') && s[5].volts === '0,09 V')(tour.state().steps))))((s => s[3].volts === '0,00 V' && s[4].volts === '2,50 V' && s[4].ohms === 'interrotto' && s[5].volts === '0,02 V')(tour.state().steps))))((s => s[1].amps === '294 mA' && s[2].volts === '0,29 V' && s[2].text.includes('290 mA'))(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.length === 6 && tour.state().steps.every(s => !/montato al contrario|bobina da 16 Ω|La bobina è interrotta|In breve/.test(s.title + s.text))))", value: true },
  ],
  'blinker-lab.html': [
    { name: 'sano: condensatore fra 3,142 e 5,864 V, piedino 7 fino a 8,59 V (simulazione Python)', fn: "(m => Math.abs(m.min - 3.142) < 0.004 && Math.abs(m.max - 5.864) < 0.004 && Math.abs(m.avg - 4.512) < 0.003)(measure(3,8)) && Math.abs(measure(2,8).max - 8.590) < 0.004", value: true },
    { name: 'sano: uscita 0,1–7,4, LED 0,1–2, base 0,1–0,7, collettore 0,1–9 V; medie 4,000 e 4,245', fn: "(o => Math.abs(o.min - 0.1) < 1e-3 && Math.abs(o.max - 7.4) < 1e-3 && Math.abs(o.avg - 4.0) < 0.003)(measure(4,8)) && Math.abs(measure(5,8).max - 2) < 1e-3 && Math.abs(measure(6,8).max - 0.7) < 1e-3 && (c => Math.abs(c.min - 0.1) < 1e-3 && Math.abs(c.max - 9) < 1e-3 && Math.abs(c.avg - 4.245) < 0.003)(measure(7,8))", value: true },
    { name: 'periodo 1,012 s: alto 0,5407, basso 0,4713', fn: "(p => Math.abs(p.period - 1.01201) < 1e-4 && Math.abs(p.high - 0.54065) < 1e-4)(parts('ok'))", value: true },
    { name: 'condensatore secco: il tester salta poco, uscita fra 3,959 e 4,047 V', fn: "(m => Math.abs(m.min - 3.959) < 0.008 && Math.abs(m.max - 4.047) < 0.008)(measure(4,8,'c-dry')) && ledLooks('c-dry') === 'fast' && buzzLooks('c-dry') === 'brrr'", value: true },
    { name: 'R2 interrotta: condensatore 0, piedino 7 a 9, uscita 7,4, LED e buzzer fissi', fn: "Math.abs(measure(3,8,'r2-open').max - 0) < 1e-3 && Math.abs(measure(2,8,'r2-open').min - 9) < 1e-3 && Math.abs(measure(4,8,'r2-open').min - 7.4) < 1e-3 && ledLooks('r2-open') === 'steady' && buzzLooks('r2-open') === 'steady' && Math.abs(measure(7,8,'r2-open').max - 0.1) < 1e-3", value: true },
    { name: 'reset a massa: tutto a 0,1 V, collettore a 9, tutto muto', fn: "[2,3,4,5,6].every(r => Math.abs(measure(r,8,'reset-low').max - 0.1) < 1e-3) && Math.abs(measure(7,8,'reset-low').min - 9) < 1e-3 && ledLooks('reset-low') === 'off' && buzzLooks('reset-low') === 'silent'", value: true },
    { name: 'LED girato: il punto 5 arriva a 7,4 V, il buzzer suona', fn: "Math.abs(measure(5,8,'led-reversed').max - 7.4) < 1e-3 && ledLooks('led-reversed') === 'off' && buzzLooks('led-reversed') === 'beep'", value: true },
    { name: 'base interrotta: base a zero, collettore a 9, LED che lampeggia', fn: "Math.abs(measure(6,8,'rb-open').max - 0) < 1e-3 && Math.abs(measure(7,8,'rb-open').min - 9) < 1e-3 && ledLooks('rb-open') === 'blink' && buzzLooks('rb-open') === 'silent'", value: true },
    { name: 'transistor interrotto: la base fa l’onda, il collettore resta a 9', fn: "Math.abs(measure(6,8,'q-open').max - 0.7) < 1e-3 && Math.abs(measure(6,8,'q-open').min - 0.1) < 1e-3 && Math.abs(measure(7,8,'q-open').min - 9) < 1e-3 && buzzLooks('q-open') === 'silent'", value: true },
    { name: 'base interrotta e transistor interrotto si distinguono solo dalla base', fn: "[1,2,3,4,5,7].every(r => JSON.stringify(measure(r,8,'rb-open')) === JSON.stringify(measure(r,8,'q-open'))) && measure(6,8,'rb-open').max !== measure(6,8,'q-open').max", value: true },
    { name: 'due canali: CH2 sulla base dice «riga ferma» col guasto, «su e giù» da sano', fn: "/^riga ferma a 0,00 V/.test(channelSays('rb-open', 6)) && /^su e giù fra 0,10 V e 0,70 V, un giro ogni 1,01 s/.test(channelSays('ok', 6))", value: true },
    { name: 'oscilloscopio: due tracce disegnate, a 50 ms/div riparte a ogni salita', fn: "(setTimebase(0.05), document.getElementById('scope-trace').getAttribute('d').length > 100 && document.getElementById('scope-trace2').getAttribute('d').length > 100 && /riparte/.test(document.getElementById('scope-note').textContent))", value: true },
    { name: 'puntali invertiti: segno meno', fn: "Math.abs(measure(8,1).min - -9) < 1e-3", value: true },
    { name: 'tabella: col transistor interrotto il collettore ha la barra, la base no', fn: "(setFault('q-open'), document.querySelector('[data-key=\"vcoll\"]').classList.contains('evidence') && !document.querySelector('[data-key=\"vbase\"]').classList.contains('changed'))", value: true },
    { name: 'quiz: tabella, guasto e tracce sane nascosti; LED e buzzer restano descritti', fn: "(setFault('rb-open'), document.getElementById('quiz').click(), document.getElementById('key-table').hidden && document.getElementById('fault-control').hidden && document.getElementById('scope-ghost').getAttribute('d') === '' && document.getElementById('scope-ghost2').getAttribute('d') === '' && /LED/.test(document.getElementById('observed').textContent) && /buzzer/.test(document.getElementById('observed').textContent))", value: true },
    { name: 'quiz: una lettura per il nero, una per ogni sonda spostata, poi Verifica mostra la tabella', fn: "(document.getElementById('quiz').click(), setProbes(6,8), setChannel(2,7), document.getElementById('verify').click(), document.getElementById('measurement-log').children.length === 3 && !document.getElementById('key-table').hidden)", value: true },
    { name: 'verdetto del quiz', fn: "quizVerdict('q-open','q-open') === 'Giusto!' && quizVerdict('ok','q-open') === 'Non è questo.'", value: true },
    { name: 'movimento ridotto: il tester mostra l’intervallo, nessun errore', reducedMotion: 'reduce', fn: "document.getElementById('big').textContent === '0,10…7,40 V'", value: true },
    { name: 'giro guidato, sano: nove passi, base 1,43 mA, collettore fra 0,10 e 9,00 V, acceso 541 ms e spento 471 ms', fn: "(setFault('ok'), tour.open(false), tour.show(6), (r => (tour.close(), setProbes(4, 8), r))((s => s.length === 9 && s[5].amps === '1,43 mA' && s[6].text.includes('fra 0,10 V e 9,00 V') && s[7].amps === '541 ms' && s[7].ohms === '471 ms' && typeof s[6].live === 'function' && /^\\d,\\d\\d V$/.test(s[6].live().volts))(tour.state().steps)))", value: true },
    { name: 'giro guidato: R2 interrotta, piedino 7 a 9,00 V tondi; resistenza di base interrotta, zero tondo; transistor interrotto, base giusta e collettore a 9 V', fn: "(setFault('r2-open'), tour.open(false), (a => (setFault('rb-open'), (b => (setFault('q-open'), (c => (tour.close(), setFault('ok'), a && b && c))((s => s[6].volts === '9,00 V' && s[6].text.includes('Eppure la base'))(tour.state().steps))))((s => s[5].volts === '0,00 V' && s[5].text.includes('Zero tondo') && s[6].text.includes('Coerente con la base'))(tour.state().steps))))((s => s.length === 8 && s[2].volts === '9,00 V' && s[2].text.includes('tondi') && s[6].volts === '0,10 V')(tour.state().steps)))", value: true },
    { name: 'aiuto da casa nel quiz: non nomina il guasto', fn: "(document.getElementById('quiz').click(), document.getElementById('tour-help').click(), (r => (tour.close(), document.getElementById('exit-quiz').click(), r))(tour.state().steps.every(s => !/montato al contrario|Qui un giro dura|È interrotta\\.|1 µF|In breve/.test(s.title + s.text))))", value: true },
  ],
};

(async () => {
  const b = await chromium.launch();
  let fail = 0, total = 0;
  for (const [file, cases] of Object.entries(cards)) {
    if (only && only !== file) continue;
    for (const c of cases) {
      total++;
      const p = await b.newPage({ viewport: { width: 380, height: 800 }, reducedMotion: c.reducedMotion || 'no-preference' });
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
