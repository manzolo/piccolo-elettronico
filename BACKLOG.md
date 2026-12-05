# Backlog del Piccolo elettronico

Dove siamo e dove dobbiamo arrivare. **In testa lo stato**, sotto il piano. Si aggiorna a ogni sezione chiusa.

## Stato (2026-12-05)

- **Sezione 1, I pezzi di base: fatta e pubblicata.** Sei schede e sei laboratori dei guasti.
- **Sezione 2, L'alimentazione: fatta e pubblicata.** Sei schede, sei laboratori dei guasti e il laboratorio di
  sezione (alimentatore completo con multimetro V⎓/V~ e oscilloscopio). Fatta tutta da Claude, grafica e
  animazioni comprese, senza Codex.
- **Revisione critica del 2026-12-03 (Codex, sola lettura): 21 punti, tutti corretti** da Claude (2026-12-03).
  In tutto 345 casi noti nei controlli.
- **Seconda revisione (Codex, sola lettura): «non pronto per la sezione 3».** 9 dei 21 punti risolti solo in parte
  e 12 rilievi nuovi (22–33): **tutti corretti** da Claude (2026-12-03), verificati uno per uno prima di correggerli;
  corretto anche lo zero comune dell'oscilloscopio nella scheda del ponte. In tutto 371 casi noti nei controlli; i tre casi
  troppo larghi (31) ora falliscono con l'errore che lasciavano passare.
- **Terza revisione breve (Codex): «pronto per la sezione 3».** Restavano due frasi categoriche (7805 e zener),
  corrette subito dopo. Revisioni chiuse.
- **Sezione 3, Comandare: fatta, manca la revisione.** MOSFET, PNP, relè, fotoaccoppiatore e potenziometro (scheda e
  laboratorio dei guasti) e il laboratorio di sezione, disegnati da Claude. Il fotoaccoppiatore ha due masse e il tester non legge con un puntale
  per parte; il potenziometro ha la manopola e un oscilloscopio che fa il giro della corsa. Revisione critica di Codex su questi tre (sotto): 14 punti, tutti verificati e corretti.
- **Puntali nuovi** (Codex, 2026-12-04): punta metallica, paradito, impugnatura e passacavo, copiati in tutti i 16
  laboratori.
- **Laboratorio di sezione** (`relay-lab.html`): NPN e relè da 12 V col diodo, lampada a 24 V con la sua massa;
  multimetro e oscilloscopio sul collettore, che mostra il colpo all'apertura; nove guasti dai due lati.
- **Seconda revisione della sezione 3** (Codex, sola lettura, su fotoaccoppiatore, potenziometro e laboratorio di
  sezione): 20 punti, tutti verificati e corretti (sotto).
- **Quiz senza frecce** (chiesto da Andrea il 2026-12-04): in tutti i laboratori le frecce delle correnti si nascondono
  durante «indovina il guasto» e tornano dopo «Verifica»; un caso noto per laboratorio.
  Allo stesso modo la luce dei diodi del ponte (ponte, fusibile, alimentatore): spenta nel quiz, accesa dopo «Verifica».
- **Quiz: giro su tutti gli indizi** (2026-12-04). Confrontati i 19 quiz guasto per guasto, a quiz appena avviato e dopo
  5 s di animazione: nel quiz restano solo gli strumenti (multimetro, oscilloscopio, registro) e ciò che si vede o si sente
  al banco (lampada, LED, clic del relè, aspetto del fusibile, LED annerito, ronzio). Tolti fino a «Verifica»: correnti dei
  rami e D3 in corto disegnato (fusibile); watt e temperatura del chip, termometro, diga, causa del salto (alimentatore);
  colore dell'aletta, onde di calore, gradi, causa del salto (7805); temperatura stimata e nucleo arrossato (trasformatore);
  pannello «potenza rispetto al limite» e onde (zener). Un caso noto per pagina.
- **Sezione 4, Il tempo e i segnali: chiusa** il 2026-12-05, fatta di notte in background senza conferme di Andrea: le
  scelte prese da sole sono nel piano, sotto, e vanno riviste da lui. Rivista da Codex (29 punti, sotto). PDF e file
  unico della sezione 3 inviati il 2026-12-04.

## Revisione dei guasti, laboratorio per laboratorio ✅ (2026-12-05)

Chiesta da Andrea il 2026-12-05: ogni lettura di ogni guasto, in tutti i 25 laboratori, deve corrispondere alla
fisica, un guasto alla volta (niente tensione dove c'è solo corrente e viceversa, «Al banco» e spiegazione d'accordo
coi numeri, «da sano» davvero sano). Codex si è fermato dopo il primo punto (la temperatura in protezione termica);
l'ha finita Claude: tutte le coppie di punti, in ogni stato dei comandi, rifatte con un conto a mano. Ogni difetto ha
un caso noto in `tools/check.js` che fallisce sulla pagina di prima (759 casi).

Difetti del modello, corretti:

- ✅ Alimentatore completo: il tester da 10 MΩ non entrava nel circuito. Fra primario e secondario (1 → 3) leggeva
  −8,89 V invece di −5,04; 1 → 4 dava 0,29 V invece di 1,52.
- ✅ PNP, emettitore–collettore interrotto, e transistor, C–E interrotto: la giunzione di base restava con la sola
  corrente di ricombinazione e leggeva più che da sana (0,84 e 0,75 V). Col collettore staccato porta la sola corrente
  di base: 0,73 V il PNP, 0,65 V l'NPN, come col carico interrotto.
- ✅ Transistor, B–E interrotta: dall'emettitore staccato usciva ancora corrente. Ora resta il solo diodo
  base–collettore (collettore a 4,54 V col tester, erano 4,56).
- ✅ 7805, uscita in corto: la riga dell'ondulazione in tabella diceva 0 V mentre l'oscilloscopio ne mostrava 0,08.

Spiegazioni che non andavano d'accordo coi numeri, corrette: trasformatore (secondario interrotto col carico acceso),
7805 (uscita in corto: media del tester), fusibile (saltato e misurato nel circuito: qualche centinaio di ohm, non OL),
NTC e varistore (varistore in corto: anche i pezzi sani leggono basso), PWM (100 nF agli estremi della manopola),
quarzo (68 pF: ampiezza con e senza sonda), buzzer (comando spento), MOSFET e PNP (carico interrotto a comando
aperto: due interruzioni in fila), transistor (LED in corto: 32 mA, non 33).

Senza difetti: resistenze, diodo, LED, condensatore, bobina, ponte, Zener, 555, operazionale, lampeggiatore, relè,
fotoaccoppiatore, potenziometro, laboratorio del relè.

Lasciati come sono, perché dichiarati nella pagina o sotto l'1–3 %:

- Fusibile: l'uscita a vuoto si ferma a 15,5 V dopo cinque periodi; a regime salirebbe ancora un poco.
- Gli «aperti» da 1 GΩ lasciano qualche centesimo di volt (fusibile 0,04 V~, altoparlante interrotto 0,02–0,05 V,
  bobina interrotta 0,09 V col tester ai suoi capi).
- 555 e lampeggiatore: scarica verso 0 V col piedino 7 a 0,1 V (tempo spento −2,5 %); tester sul condensatore con
  R2 da 680 kΩ (dichiarato). Con una resistenza interrotta il condensatore resta a zero: le correnti di polarizzazione
  di un 555 bipolare non sono modellate.
- PWM, resistenza di gate interrotta: ai suoi capi il tester leggerebbe 7,19 V invece di 7,26.
- Quarzo: la capacità dei puntali del tester non è contata (dichiarato).
- PNP, emettitore–base interrotto: stesso schema del transistor (il termine di trasporto resta), ma qui il collettore
  non va mai sopra la base e la corrente in gioco è 10⁻¹⁴ A: nessuna lettura cambia.

## Giro guidato («aiuto da casa») ✅ nei 25 laboratori

Chiesto da Andrea il 2026-12-05: un giro che misura il circuito tratto per tratto e spiega perché ci sono quei volt,
quegli ampere, quegli ohm, con un orologio che lo fa avanzare; richiamabile quando serve, anche nel quiz.

- ✅ Prototipo nel laboratorio del LED (`led-faults.html`): pannello in basso, orologio che avanza da solo (tocco =
  pausa), puntali che si spostano, tratto illuminato, tre caselle volt / ampere / ohm. I testi nascono dai numeri del
  risolutore col tester collegato in quel tratto, in ogni guasto e a interruttore aperto o chiuso. Nel quiz («Aiuto da
  casa») ragiona solo su ciò che il tester legge, non nomina il guasto, costa le sue misure e resta scritto nell'esito.
  Il motore sta fra i segni `tour:start` / `tour:end`, uguale per ogni pagina; la pagina fornisce `tourSteps()`.
- ✅ Visto da Andrea il 2026-12-05 («mi piace molto»): aggiunto il pulsante Pausa in vista, e la pausa scelta resta
  anche al giro dopo.
- ✅ Sezione 1: resistenze, diodo (con i due passi della prova diodi), transistor (prima il ramo di base, poi quello
  del LED, con la saturazione), condensatore (riparte da scarico, caselle vive con il tempo), bobina (il colpo
  all'apertura acquisito dall'oscilloscopio). Tre casi noti per laboratorio.
- ✅ Sezione 2: trasformatore, ponte, Zener, 7805, fusibile, NTC e varistore (a spina staccata, in ohm, più la NTC a
  caldo e la lente), alimentatore completo (secondario, dopo il ponte, ripple, caduta e calore del 7805, uscita).
- ✅ Sezione 3: MOSFET (il gate appeso che il tester scarica), PNP, relè (col colpo all'apertura), fotoaccoppiatore
  (la barriera), potenziometro, laboratorio del relè (i due lati).
- ✅ Sezione 4: 555 (caselle vive, «il tempo, chi lo decide»), PWM (le medie e il duty), operazionale (picco-picco e
  guadagno), quarzo (la sonda è un pezzo del circuito), buzzer e altoparlante, lampeggiatore.
  Tre casi noti per laboratorio (numeri da sano, un guasto, «nel quiz non nomina il guasto»): 837 casi in tutto.
- ⬜ Le schede dei componenti (quelle senza guasti): da proporre ad Andrea, non iniziate.

## Guasti a catena (2026-12-05)

Chiesti da Andrea: un pezzo rotto che ne fa saltare un altro. Si scrivono come tali («A catena: …»), con la causa e il
danno, e restano un guasto solo per l'esercizio: la seconda rottura è la conseguenza della prima.

- ✅ Alimentatore completo: elettrolitico in corto → fusibile del primario saltato, annerito (si vede guardandolo, anche
  nel quiz). Tutto a zero; la prova dell'elettrolitico fuori dal circuito dice 0 Ω. Cambiare solo il fusibile non serve.
- ✅ PWM: diodo del motore mancante → MOSFET in corto dopo le valanghe. Misure identiche al MOSFET in corto: le
  distingue la nuova «prova a circuito spento» del diodo e del MOSFET. Nel quiz, scambiarli vale «quasi».
- ⬜ Altri candidati: resistenza del LED in corto → LED bruciato e aperto; uscita del 7805 in corto prolungata; nel relè,
  il transistor ucciso dal colpo della bobina come guasto a sé (oggi è un evento).

## Revisione della sezione 4 (2026-12-05)

Fatta da Codex in sola lettura su tutta la sezione, verificata punto per punto da Claude; tutti e 29 i punti presi.
Dove la correzione si può controllare con un caso noto, il caso fallisce sulla versione di prima.

- ✅ Fisica e conti. Laboratorio del PWM: il 100 kΩ non toccava il gate nel disegno; la spiegazione del diodo mancante
  diceva «il drain sale appena» (sale da 3,88 a 10,97 V, perché il motore si ferma) e «la corrente si ferma a ogni
  giro» anche al 99 %, dove non si ferma (0,247 A, conto Python); i due puntali sullo stesso punto davano 51 mV invece
  di zero; la parte sotto lo zero (il motore senza diodo scende a −53 V) non era segnalata. Scheda del 555: il tester
  campionava 60 punti e sbagliava fino a 0,26 V; la frase «sembra fermo» scelta dalla frequenza, ora dall'escursione
  vera. Quarzo: il «tempo di partenza» era quello di un'onda a 0,8 V su 4,08; ora è il 90 % dell'ampiezza, 191 µs.
  Buzzer: la traccia dell'oscilloscopio tornava indietro nel tempo dopo il colpo.
- ✅ Sicurezza e diagnosi. LED girato: 7,4 V in inverso, molti LED ne reggono 5 (555 e lampeggiatore). Scheda del buzzer:
  il diodo sul pezzo mancava. Quarzo: LED senza resistenza e microcontrollore senza massa nel disegno. Frequenza strana
  ≠ condensatore per forza (anche resistenze, tolleranza, temperatura); frequenza esatta solo con un frequenzimetro
  preciso; cono bloccato «invisibile a ogni strumento» → al tester; passivo piezo dà OL; op-amp: «più e meno
  diversi = retroazione rotta» solo se il segnale non satura già; piedini e punti di misura non più mescolati.
- ✅ PWM: «metà duty = metà velocità e metà luce» corretto (41 % di velocità; la lampadina è una resistenza fissa).
- ✅ Interfaccia: aggancio dell'oscilloscopio del 555 che falliva a 101 ms; registro del quiz che rivelava il periodo
  o una «striscia» anche con la sonda su una tensione ferma; «Riduci movimento» cambiato a pagina aperta; animazione
  del quarzo che continuava col modello vecchio; gruppi SVG nascosti con la sola `hidden`.
- ✅ Casi noti: 99 % senza diodo con corrente, durata della valanga e velocità di riferimento; tester della scheda del
  555 controllato a una fase precisa. Testi qualificati dove il modello semplifica (tester sul 680 kΩ, margine del
  quarzo, media del tester col PWM a 124 Hz, LED fermo col clock fermo, reset senza punto di misura).

## Seconda revisione della sezione 3 (2026-12-04)

Fatta da Codex in sola lettura su fotoaccoppiatore, potenziometro e laboratorio di sezione, verificata punto per punto
da Claude. Dove la correzione si può controllare con un caso noto, il caso fallisce sulla versione di prima.

- ✅ 1. Fotoaccoppiatore, scheda: un filo disegnato sopra la resistenza da 1 kΩ la cortocircuitava; ridisegnato.
- ✅ 2. PC817: il pallino era accanto al piedino 4; ora sta al piedino 1.
- ✅ 3. Soglie 0,8/2 V dichiarate come TTL (74LS); la 74HC ne ha altre.
- ✅ 4. Laboratorio di sezione: l'oscilloscopio era una sonda ideale e col collettore appeso dava 12 V contro i 0,01 del
  tester; ora è una ×10 da 10 MΩ, d'accordo col tester.
- ✅ 5. Contatti incollati: «il relè ha fatto clic» anche con la bobina spenta. Bobina e contatto ora sono due stati
  separati, anche nel laboratorio del relè.
- ✅ 6. Senza diodo: impulso e corto sono una scelta didattica, detta come tale; al banco il danno può essere un altro.
- ✅ 7. Potenziometro a due piedini: tolto il motorino; il cursore regge poco, per la potenza comanda un transistor.
- ✅ 8. Fotoaccoppiatore: staccare la spina non basta, i condensatori restano carichi.
- ✅ 9. Ohm sul potenziometro: va tolto dal circuito, se no il carico fa da strada (10 kΩ invece di OL).
- ✅ 10. Corrente del LED: prima si controlla il valore della resistenza, poi si fa il conto.
- ✅ 11. Diagnosi solo «fra i guasti dell'esercizio»: carico in corto per il potenziometro, base da guardare prima di
  dare il transistor in corto.
- ✅ 12. Pull-up aperta: «5 V fra 4 e 5» non la distingue dal fototransistor in corto; la prova è a comando aperto.
- ✅ 13. Un puntale per parte: il laboratorio non dà numeri per scelta; il tester fa lui l'unico collegamento.
- ✅ 14. Lettere A/B dei potenziometri: convenzione comune, non universale.
- ✅ 15. Il giro dell'oscilloscopio è un'acquisizione a parte; detto, e detto che il gracchio si vede solo lì.
- ✅ 16. Nel quiz le frecce delle correnti dicevano troppo (pull-up aperta contro fototransistor in corto): nascoste
  nel fotoaccoppiatore e nel laboratorio di sezione.
- ✅ 17. Freccia del cursore nera nel tema scuro: ora ha il colore dei fili.
- ✅ 18. Casi delle forme d'onda deboli: ora campioni intermedi da conti indipendenti, lunghezze, buchi e recuperi.
- ✅ 19. Casi «converge»: ora numeri finiti dalla stessa parte e nessun numero a cavallo.
- ✅ 20. Nome di un caso sbagliato (1,02 V invece di 0,815 V); corretto, con la sua asserzione.

## Revisione della sezione 3 (2026-12-04)

Fatta da Codex in sola lettura su MOSFET, PNP e relè, verificata punto per punto da Claude. Ogni correzione ha il suo
caso noto, che fallisce sulla versione di prima.

- ✅ 1. Relè, diodo girato: all'apertura diceva «il diodo ha fermato il colpo».
- ✅ 2. Relè: «il diodo non si misura» insegnava una diagnosi distruttiva; al banco si guarda e si prova a circuito spento.
- ✅ 3. PNP: «tiene la base 7 V sotto l'emettitore»: è il comando a stare 7 V sotto, la base resta a circa 0,7 V.
- ✅ 4. MOSFET: «passa i 150 °C e si rompe» dedotto dalla sola potenza; ora è un rischio, senza numeri inventati.
- ✅ 5. MOSFET: la prova del corto drain–source vuole il gate collegato al source e il pezzo staccato.
- ✅ 6. Regola della diga troppo generale: vale nel ramo che dovrebbe condurre; un carico acceso ha la tensione anche da sano.
- ✅ 7. Relè: «pochi millivolt sul contatto» dice qualcosa solo se nel carico passa corrente.
- ✅ 8. Relè: la bobina interrotta col diodo in parallelo; in ohm segna OL solo col diodo staccato.
- ✅ 9. Grafico del relè: il salto era disegnato a 9,9 V invece di 8,5.
- ✅ 10. Laboratorio del relè: il testo del colpo restava da un guasto all'altro, anche nel quiz.
- ✅ 11. MOSFET con «Riduci movimento»: le frecce del gate non sparivano più.
- ✅ 12. Quiz dei tre laboratori: lampada e relè si vedevano solo dal disegno; ora c'è anche una riga di testo.
- ✅ 13. Casi noti del MOSFET troppo larghi: ora valori esatti.
- ✅ 14. Icona del relè nell'indice: il collegamento tratteggiato coperto da una linea piena.

## Seconda revisione (2026-12-03)

⬜ da correggere · ✅ corretto. Fra parentesi il punto della prima revisione che resta aperto.

Scelte fatte nelle correzioni:
- Scarica (22): oltre i 100 W iniziali il calcolatore non consiglia una resistenza: dice di aumentarla e quanto
  (la resistenza che dà 10 W all'inizio).
- Ciclo termico (26): la commutazione avviene nell'istante in cui la temperatura tocca la soglia, anche a passi
  di 100 ms; il resto del passo si integra nella fase nuova.
- Termometro (28): segna il chip (stima); il dissipatore è scritto a parte, 6 °C/W più freddo.
- Schema sul telefono (18): un pulsante «Ingrandisci lo schema» lo raddoppia in una finestra che scorre.
- Carico noto (29): deve chiedere la corrente dell'apparecchio, e si guarda l'ingresso mentre è attaccato.

**Sicurezza**
- ✅ 22. Calcolatore della scarica: se nessuna potenza dell'elenco basta, consiglia comunque 100 W (4700 µF a
  400 V con 100 Ω fanno 1600 W all'inizio). Deve dire che la resistenza va aumentata.
- ✅ 23. Riquadro dell'oscilloscopio (1): con A−B ogni canale resta riferito a terra e deve reggere la sua tensione
  verso terra.
- ✅ 24. Fusibile (4): «L è il vetro, H la ceramica» è sbagliato; L e H sono classi di potere d'interruzione.
- ✅ 25. Trasformatore: «OL» del tester non dimostra un isolamento sicuro.

**Fisica**
- ✅ 26. Alimentatore con «Riduci movimento»: la soglia termica si controlla solo a fine passo (ciclo 125–157 °C).
- ✅ 27. Laboratorio del fusibile: manca il voltmetro da 10 MΩ nel calcolo.
- ✅ 28. Termometro dell'alimentatore: temperatura del chip e del dissipatore confuse.
- ✅ 33. Laboratorio del 7805 con «Riduci movimento» (8, 15): il tempo è fermo, lo spegnimento non si vede mai.

**Didattica**
- ✅ 29. Diagnosi ancora date per certe (12): la prova con 50 Ω verifica solo 100 mA; lo zener.
- ✅ 30. Zener (3): il termometro usato come prova di troppa potenza.
- ✅ Gli altri punti della prima revisione risolti solo in parte (14, 16, 18, 21): come in
  `review-2`, sezione per sezione.

**Controlli e uso**
- ✅ 31. Tre casi noti troppo larghi (soglie 130–150, «short mai sopra 0,1 V», il riquadro contato solo negli
  elementi).
- ✅ 32. File unico: non funzionano i link al 7805 (nome con cifre) e i rimandi con `#`.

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

### 3. Comandare ✅

Come un segnale piccolo accende una cosa grossa. È il seguito del transistor.

| | Scheda | Laboratorio dei guasti |
|---|---|---|
| ✅ | MOSFET a canale N: comandato a tensione, la soglia, la resistenza da acceso | gate aperto (appeso: si accende da solo), drain‑source in corto, resistenza verso massa sul gate mancante |
| ✅ | Transistor PNP: l'NPN capovolto, comanda dal lato del + | come l'NPN, a specchio |
| ✅ | Relè: un interruttore mosso da una bobina, col diodo | bobina aperta, contatti bruciati, diodo mancante (il transistor muore) |
| ✅ | Fotoaccoppiatore: un LED e un fototransistor chiusi insieme, l'isolamento, il LED che invecchia | LED aperto, resistenza troppo grande, LED invecchiato, uscita in corto o aperta, resistenza di pull‑up aperta; mai un puntale di qua e uno di là |
| ✅ | Potenziometro e trimmer: il partitore regolabile, il carico che lo piega, l'uso a due piedini | pista interrotta (due punti), cursore che gracchia (si vede solo all'oscilloscopio), cursore staccato, trimmer da 100 kΩ |

✅ **Laboratorio di sezione** (`relay-lab.html`): un relè comandato da un NPN, la lampada su un altro circuito; multimetro e
oscilloscopio; nove guasti (resistenza di base, transistor in corto, bobina, diodo mancante o girato, alimentatore della
lampada, contatti bruciati o incollati, lampada).

### 4. Il tempo e i segnali ✅

Quello che si vede solo con l'oscilloscopio.

| | Scheda | Laboratorio dei guasti |
|---|---|---|
| ✅ | Timer 555: il lampeggiatore, la frequenza da R e C | condensatore staccato (oscilla a 200 kHz, LED a metà luce), in corto, secco; R1 aperta; R2 sbagliata; reset a massa; LED girato |
| ✅ | PWM: un'onda quadra che regola luce e motori con quanto resta accesa (il 555 che comanda il MOSFET della sezione 3) | potenziometro del duty staccato (duty bloccato), diodo sul motore mancante, frequenza troppo bassa (il LED sfarfalla) |
| ✅ | Amplificatore operazionale: confronta e amplifica, il guadagno dalle resistenze | retroazione aperta (uscita incollata al +), alimentazione mancante |
| ✅ | Quarzo: il diapason del circuito digitale | quarzo morto (niente clock), condensatori di carico sbagliati |
| ✅ | Buzzer e altoparlante | bobina aperta, cono bloccato |

✅ **Laboratorio di sezione** (`blinker-lab.html`): il lampeggiatore col 555 che accende un LED e, attraverso un NPN, un
buzzer attivo; multimetro e oscilloscopio a due canali (le sonde rispetto alla massa). Guasti: condensatore secco, R2
interrotta, reset a massa, LED girato, resistenza di base interrotta, transistor interrotto (si distingue dalla base
interrotta solo misurando la base).

#### Piano di lavoro (scritto la notte del 2026-12-05; Andrea dorme, decisioni prese da Claude, da rivedere)

Andrea ha chiesto di farla tutta in background, senza conferme. Le scelte sotto sono mie: dove c'era un dubbio ho
preso la strada più semplice e l'ho scritta qui.

**Regole che valgono per ogni pagina** (le stesse della sezione 3, più quelle imparate il 2026-12-04):
- scheda animata + laboratorio dei guasti, file autonomi offline, telefono prima di tutto, tema chiaro e scuro,
  «Riduci movimento», multimetro da 10 MΩ, puntali nuovi;
- **il multimetro sui segnali che cambiano**: sotto 2–3 Hz il numero salta (si mostra fra cosa salta), sopra fa la
  media; la forma la dice solo l'oscilloscopio, con la base dei tempi lenta e veloce;
- **quiz senza indizi**: frecce, luci interne, watt, temperature e analogie tacciono fino a «Verifica»; restano gli
  strumenti e quello che si vede o si sente al banco (LED, lampada, motore che gira, suono); la pagina passa il
  confronto guasto per guasto prima del commit;
- casi noti in `tools/check.js` con i conti fatti a parte (Python), controprova su una copia rotta;
  `tools/layout.js` pulito; un commit per scheda chiusa.

**Le schede, nell'ordine:**
1. **Timer 555** (`timer-555.html`, `timer-555-faults.html`). NE555 astabile a 9 V, R1 10 kΩ, R2 68 kΩ, C 10 µF,
   LED con 470 Ω sull'uscita: alto 0,693·(R1+R2)·C = 0,54 s, basso 0,693·R2·C = 0,47 s, circa 1 Hz. Il condensatore
   va su e giù fra 3 V e 6 V (un terzo e due terzi). Scheda: R2 e C regolabili, due tracce (condensatore e uscita).
   Guasti: condensatore staccato (restano i picofarad dei fili: oscilla a centinaia di kHz e il LED sembra acceso a
   metà, **non** «non oscilla»), condensatore in corto (uscita ferma alta), R1 aperta (uscita ferma alta, ma il
   piedino 7 a 0 V invece che a 7,8 V), R2 da 680 kΩ (un lampeggio ogni 10 s), reset a massa (uscita ferma bassa),
   LED girato.
2. **PWM** (`pwm.html`, `pwm-faults.html`). ✅ Un 555 con potenziometro e due diodi (duty dal 2 al 99 %, frequenza
   ferma intorno ai 1240 Hz) comanda un MOSFET e un motorino a 12 V col diodo (4 Ω, 10 mH, 0,3 A di carico: la corrente
   non si ferma mai dentro un giro). Il tester sul motore legge la media, vicina ma non uguale a D × 12 V: la forza
   controelettromotrice si assesta dove la corrente media basta al carico. Guasti: cursore staccato (uscita ferma alta,
   motore al massimo e muto), diodo mancante (picco a 65 V per circa 100 µs, MOSFET in valanga; con la corrente
   tagliata a ogni giro il motore resta fermo e ronza fino a duty alti), condensatore **10** volte più grande (124 Hz,
   fischio basso, motore più svelto del dovuto: a 100 volte il motore andrebbe a scatti e il modello a forza costante
   dentro un giro non varrebbe più), resistenza di gate aperta, MOSFET in corto (si distingue dal cursore solo
   guardando l'uscita).
3. **Amplificatore operazionale** (`op-amp.html`, `op-amp-faults.html`). LM358 a 12 V singola: comparatore (LED che
   si accende oltre una soglia) e non invertente G = 1 + Rf/Rg. Guasti: retroazione aperta (uscita incollata in alto),
   Rg aperta (guadagno 1), alimentazione mancante, Rf sbagliata, ingresso staccato.
4. **Quarzo** (`crystal.html`, `crystal-faults.html`). Oscillatore Pierce con una porta 74HC04, quarzo da 16 MHz,
   condensatori da 22 pF, 1 MΩ di polarizzazione. Il tester legge circa metà alimentazione sia che oscilli sia che no:
   serve l'oscilloscopio con la sonda ×10 (la ×1 lo può fermare). Guasti: quarzo morto, condensatori sbagliati,
   resistenza da 1 MΩ aperta.
5. **Buzzer e altoparlante** (`buzzer-speaker.html`, `buzzer-speaker-faults.html`). Buzzer attivo (vuole continua)
   e passivo/altoparlante (vuole un'onda), con il suono vero nel browser su richiesta. Guasti: bobina aperta, cono
   bloccato, buzzer attivo girato, passivo alimentato in continua.
6. **Laboratorio di sezione** (`blinker-lab.html`): il lampeggiatore col 555 che accende un LED e fa suonare un buzzer
   attraverso un transistor; multimetro e oscilloscopio a due canali; guasti dalle schede sopra.

**Chi fa cosa:** Claude fa 555, PWM e laboratorio di sezione; operazionale, quarzo e buzzer li fanno in parallelo
tre copie di Claude (stesse regole, senza commit), che Claude rivede, collega (indice, navigazione, `build.js`,
casi) e committa. Alla fine: revisione critica di Codex in sola lettura, correzioni, PDF e file unico su Telegram,
questo backlog e la scheda del gemello.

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
