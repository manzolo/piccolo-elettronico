# Strumenti del Piccolo elettronico

Le pagine in `..` sono file HTML autonomi: si aprono e si modificano a mano. Questi script servono solo a
controllarle e a rifare il PDF e il file unico.

## Cosa serve

- Node.js e Playwright con Chromium: `cd tools && npm install playwright && npx playwright install chromium`
- `pdfunite` (pacchetto `poppler-utils`) per il PDF.

## Comandi (da `tools/`)

| Comando | Cosa fa |
|---|---|
| `node check.js` | Prova ogni pagina nei casi noti (12 V con 500 Ω → 20 mA, R·C = 1 s, le letture dei guasti…): legge i numeri mostrati e quelli del risolutore. `node check.js led.html` per una sola pagina. |
| `node layout.js` | Ogni pagina a 360 e 412 px, tema chiaro e scuro: niente scroll orizzontale, niente errori JavaScript. `--shots cartella` salva le schermate. |
| `node build.js` | Rifà `il-piccolo-elettronico.pdf` (una pagina per scheda, con istantanee e la tabella dei guasti) e `il-piccolo-elettronico.html` (tutte le pagine in un file solo, comodo da mandare). |

Dopo ogni modifica a una pagina: `node check.js`, `node layout.js`, poi `node build.js`.

## Il controllo controlla davvero?

Prova a rompere apposta una copia: copia la cartella, nella copia metti per esempio `const LED_VF = 0;` in
`led.html`, e lancia `node check.js --dir /percorso/della/copia`. I casi del LED devono fallire; sulla copia
identica, invece, devono passare tutti.
