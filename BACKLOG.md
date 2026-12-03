# Backlog del Piccolo elettronico

Dove siamo e dove dobbiamo arrivare. **In testa lo stato**, sotto il piano. Si aggiorna a ogni sezione chiusa.

## Stato (2026-12-03)

- **Sezione 1, I pezzi di base: fatta e pubblicata.** Sei schede e sei laboratori dei guasti.
- **Sezione 2, L'alimentazione: fatta e pubblicata.** Sei schede, sei laboratori dei guasti e il laboratorio di
  sezione (alimentatore completo con multimetro V⎓/V~ e oscilloscopio). Fatta tutta da Claude, grafica e
  animazioni comprese, senza Codex.
- **Revisione critica del 2026-12-03 (Codex, sola lettura): 21 punti, tutti corretti** da Claude (2026-12-03).
  In tutto 345 casi noti nei controlli. Revisione finale di Codex dopo le correzioni: vedi il resoconto della
  sessione; quello che emerge si mette qui prima della sezione 3.
- Sezioni 3, 4 e 5: da fare, in quest'ordine, dopo la revisione.

## Revisione del 2026-12-03

Fatta da Codex in sola lettura sulle sezioni 1 e 2, verificata punto per punto da Claude. ⬜ da correggere · ✅ corretto.

Scelte fatte nelle correzioni:
- Oscilloscopio (1): quello virtuale ha una sonda differenziale, dichiarata; in ogni laboratorio con l'oscilloscopio
  c'è lo stesso riquadro «Con un oscilloscopio vero» e un avviso quando il nero non è sulla massa. Il nero non è
  bloccato perché i puntali sono gli stessi del multimetro.
- Trasformatore (2): il cursore arriva ancora a 230 V (il gradino uno a uno è il trasformatore d'isolamento del
  banco); oltre 50 V cambiano avviso e colore.
- Zener (3): l'indicatore è «potenza rispetto al limite»; al banco termometro a contatto o termocamera.
- 7805 (15): il riferimento di tutte le pagine è «il 7805 di queste pagine»: si spegne a 150 °C, riparte a 130 °C,
  65 °C/W senza aletta. I valori veri cambiano fra marche: si guarda il datasheet.
- Varistore (6): oltre i 100 J il modello si ferma e lo dice; niente più «l'apparecchio è salvo».
- Alimentatore (20): tre guasti dell'elettrolitico, capacità ridotta, ESR alta, tutte e due.
- Navigazione (16): «Precedente/Successiva» fra le schede, in un ordine solo (sezione 1, poi sezione 2); ogni
  laboratorio rimanda alla sua scheda e all'indice.

**Sicurezza**
- ✅ 1. Oscilloscopio usato come un multimetro flottante (rosso e nero su due punti qualsiasi): la massa della sonda
  vera è a terra. Dichiarare la sonda differenziale virtuale e insegnare il collegamento della sonda normale.
- ✅ 2. Trasformatore: il secondario arriva a 230 V ma la pagina dice sempre «si misura qui».
- ✅ 3. Zener: «senti col dito»; e l'indicatore di calore confonde potenza e temperatura.
- ✅ 4. Fusibile: il ricambio va scelto anche per potere d'interruzione, AC/DC, dimensioni e serie.
- ✅ 5. Varistore: il ricambio non è solo la tensione (VAC, energia, corrente impulsiva, tensione residua).
- ✅ 21. Condensatore: come si scarica davvero (resistenza, potenza, tempo, misura finale), con E = ½CV².

**Fisica**
- ✅ 6. Varistore oltre i 100 J: il calcolo non simula il guasto e il testo promette «l'apparecchio è salvo».
- ✅ 7. 7805 senza condensatori: l'oscillazione è un caso, non una regola; dirlo.
- ✅ 8. 7805 col ciclo termico: oscilloscopio e multimetro mostrano stati diversi.
- ✅ 9. Bobina col diodo: corrente e tensione non rispettano V = L·di/dt durante la scarica.
- ✅ 10. Ponte: il voltmetro da 10 MΩ trascurato cambia una lettura con D3 in corto.
- ✅ 15. Soglie termiche del 7805 diverse fra scheda (125/112 °C) e alimentatore (150/130 °C).
- ✅ 20. «ESR alta» nell'alimentatore riduce anche la capacità: separare i due guasti.

**Didattica**
- ✅ 11. Ponte integrato: la prova diodi in circuito non basta con un piedino staccato.
- ✅ 12. Diagnosi date per certe quando ci sono altre cause (LED a 0 V, 7805 che torna a 5 V senza carico).
- ✅ 13. La regola della diga applicata al 7805 che funziona.
- ✅ 14. «Ripple» a volte picco-picco, a volte efficace; V~ presuppone un true-RMS.
- ✅ 19. Resistenza: manca la potenza (stessi ohm non vuol dire stesso ricambio).

**Uso**
- ✅ 16. Navigazione rimasta al vecchio giro di sei schede.
- ✅ 17. «Riduci movimento» rende indistinguibili due guasti termici dell'alimentatore.
- ✅ 18. Schema dell'alimentatore: scritte e punti troppo piccoli sul telefono.

## L'idea

Le schede sono divise **per il posto dove il pezzo sta dentro un apparecchio**, non fra base e avanzato o fra
analogico e digitale. Si ripara così: prima l'alimentazione, poi chi comanda, poi i segnali. Ogni sezione è un
catalogo di pezzi e insieme un pezzo del metodo di riparazione.

Ogni sezione ha **una scheda per componente** e **un laboratorio dei guasti per componente**, più un **laboratorio
di sezione**: un circuito piccolo ma vero, che mette insieme i pezzi della sezione, con i suoi guasti tipici e la
modalità «indovina il guasto».

## Le sezioni

Legenda: ✅ fatta · 🔶 in corso · ⬜ da fare.

### 1. I pezzi di base ✅

| | Scheda | Laboratorio dei guasti |
|---|---|---|
| ✅ | Resistenza: legge di Ohm | partitore: aperta, in corto, valore sbagliato |
| ✅ | Condensatore: il serbatoio, R·C | aperto, in corto, perdita |
| ✅ | Bobina: il volano, il colpo all'apertura | aperta, diodo di ricircolo mancante o girato |
| ✅ | Diodo: il senso unico, 0,7 V | aperto, in corto, girato; prova diodi |
| ✅ | LED: soglia 2 V, la resistenza in serie | aperto, girato, resistenza troppo piccola |
| ✅ | Transistor NPN come interruttore: 0,7 V fra base ed emettitore | nove guasti, multimetro su ogni punto |

### 2. L'alimentazione ✅

Da dove arriva l'energia e chi la protegge. È la parte che si rompe più spesso.

| | Scheda | Cosa deve far vedere | Laboratorio dei guasti |
|---|---|---|---|
| ✅ | Trasformatore | abbassa l'alternata; il rapporto delle spire; primario e secondario separati | primario aperto, secondario aperto, spire in corto (scalda, tensione bassa) |
| ✅ | Ponte raddrizzatore | l'alternata diventa onde tutte positive; con il condensatore diventa continua, il picco (12 V efficaci → circa 16 V a vuoto) e il ripple | un diodo aperto (ripple doppio, a 50 Hz), un diodo in corto (fusibile), condensatore secco |
| ✅ | Diodo zener | tiene ferma una tensione con la sua resistenza; al contrario del diodo normale | zener aperto (la tensione sale), in corto (0 V), resistenza sbagliata |
| ✅ | Regolatore 7805 | entra fra 7 e 30 V, esce 5 V; la caduta minima; il calore = (Vin − 5) × I | regolatore aperto, ingresso troppo basso, uscita in corto, condensatori mancanti (può oscillare) |
| ✅ | Fusibile | si sacrifica; rapido e ritardato; la domanda vera è *perché* è saltato | fusibile aperto con la causa a valle da trovare |
| ✅ | NTC e varistore | l'NTC frena il colpo all'accensione e poi si scalda; il varistore taglia le sovratensioni | NTC aperta, varistore in corto o esploso |

✅ **Laboratorio di sezione** (`power-supply-lab.html`): un alimentatore lineare completo dalla presa ai 5 V (fusibile, trasformatore, ponte,
elettrolitico, 7805), con il multimetro e l'oscilloscopio virtuali. Guasti: elettrolitico con la capacità ridotta, con la ESR
alta o con tutte e due, diodo del ponte aperto, regolatore che scalda, carico in corto. La rete resta disegnata ma non si misura: come al banco,
le misure si fanno dal secondario in giù.

Al banco va d'accordo con la strada del raddrizzatore e degli elettrolitici (tappa 06, strade B ed E del quaderno).

### 3. Comandare ⬜

Come un segnale piccolo accende una cosa grossa. È il seguito del transistor.

| | Scheda | Laboratorio dei guasti |
|---|---|---|
| ⬜ | MOSFET a canale N: comandato a tensione, la soglia, la resistenza da acceso | gate aperto (appeso: si accende da solo), drain‑source in corto, resistenza verso massa sul gate mancante |
| ⬜ | Transistor PNP: l'NPN capovolto, comanda dal lato del + | come l'NPN, a specchio |
| ⬜ | Relè: un interruttore mosso da una bobina, col diodo | bobina aperta, contatti bruciati, diodo mancante (il transistor muore) |
| ⬜ | Fotoaccoppiatore: un LED e un fototransistor chiusi insieme, l'isolamento | LED aperto, uscita in corto |
| ⬜ | Potenziometro e trimmer: il partitore regolabile | pista interrotta, cursore che gracchia (salti nella lettura) |

**Laboratorio di sezione**: un relè comandato da un transistor (o da un MOSFET), con un carico sul contatto.

### 4. Il tempo e i segnali ⬜

Quello che si vede solo con l'oscilloscopio.

| | Scheda | Laboratorio dei guasti |
|---|---|---|
| ⬜ | Timer 555: il lampeggiatore, la frequenza da R e C | condensatore aperto (non oscilla), resistenza sbagliata (frequenza sbagliata) |
| ⬜ | Amplificatore operazionale: confronta e amplifica, il guadagno dalle resistenze | retroazione aperta (uscita incollata al +), alimentazione mancante |
| ⬜ | Quarzo: il diapason del circuito digitale | quarzo morto (niente clock), condensatori di carico sbagliati |
| ⬜ | Buzzer e altoparlante | bobina aperta, cono bloccato |

**Laboratorio di sezione**: il lampeggiatore con il 555 visto con l'oscilloscopio.

### 5. Il digitale ⬜

Zeri e uni, visti da chi ripara.

| | Scheda | Laboratorio dei guasti |
|---|---|---|
| ⬜ | Livelli logici: cosa è uno zero e cosa è un uno, 3,3 V e 5 V, l'ingresso appeso | ingresso senza resistenza di pull‑up che legge a caso |
| ⬜ | Porte logiche: AND, OR, NOT con interruttori e LED | uscita bloccata alta o bassa |
| ⬜ | Il microcontrollore visto da fuori: alimentazione, clock e reset | le tre misure quando un circuito digitale non parte |

**Laboratorio di sezione**: una scheda che non parte, da diagnosticare con le tre misure.

## Come si fa una sezione

1. **Codex solo per lo stretto necessario** (Andrea, 2026-12-02): la grafica e le animazioni nuove (disegni SVG,
   movimenti, grafici dal vivo). Il contorno lo fa Claude: testi, fisica e risolutore, casi noti, indice, rimandi,
   PDF, file unico, backlog. Prompt corti e mirati, un pezzo grafico per chiamata, riusando il risolutore, il
   multimetro e lo stile delle pagine già fatte invece di farli rifare. Il credito va a finestre di 5 ore.
2. **Claude rivede** la fisica e i testi e corregge. I testi sono semplici, a frasi corte, con le immagini già usate
   (l'acqua, la diga per il circuito interrotto, il dito che preme l'interruttore del transistor).
3. **Controlli** (`tools/README.md`): casi noti in `tools/check.js` per ogni pagina nuova; un errore iniettato in una
   copia, con la copia identica come controprova; `tools/layout.js` a 360 e 412 px in tema chiaro e scuro.
4. **Indice, PDF e file unico**: `tools/build.js`.
5. **Commit e push su `main`**: GitHub Pages pubblica da solo. Nessun riferimento personale né percorso di casa
   nei file.
6. Il PDF e il file unico arrivano ad Andrea su Telegram; questo backlog si aggiorna (stato in testa, ✅ nelle
   tabelle).

Se Codex finisce il credito a metà, le pagine che mancano non si rifanno alla meno peggio: si lasciano ⬜ qui, con il
prompt pronto, e si riprende alla finestra successiva.
