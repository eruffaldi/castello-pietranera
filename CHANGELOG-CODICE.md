# Changelog — codice
Engine, parser, app e strumenti. Formato: Keep a Changelog. SemVer: MAJOR cambia il contratto JSON o lo schema del salvataggio.
I contenuti del gioco hanno un flusso separato in CHANGELOG-STORIA.md.

## [0.18.0] — 2026-12-31
### Aggiunto
- Regole per gli ambienti sotterranei: buio, umidità, pozzi. Al buio si può riaccendere la lanterna, oltre che risalire.
- SR-057 – SR-061, fra cui una verifica della geometria del labirinto. Totale 64 test unitari.
### Corretto
- La lanterna senza olio non si riaccende più per un turno.

## [0.17.0] — 2026-12-31
### Aggiunto
- Leggere e sfogliare: li decide il verbo usato da chi gioca, qualunque cosa risponda il modello. Il contratto non cambia.
- Uscite nascoste fino alla scoperta, nel motore e nei collegamenti dell'interfaccia.
- Quattro casi nel golden set e SR-051 – SR-056. Totale 59 test unitari.
### Modificato
- L'impronta dei salvataggi considera solo gli oggetti spostati: aggiungerne di nuovi non segnala più come cambiate le partite in corso.

## [0.16.0] — 2026-12-31
### Aggiunto
- Mangiare, bere, assaggiare e brindare nelle regole e nei prompt: sono USE, il contratto dei comandi non cambia.
  Annusare e toccare restano EXAMINE.
- Quattro casi nel golden set, SR-049 e SR-050. Totale 53 test unitari.

## [0.15.1] — 2026-12-31
### Aggiunto
- Versione e data di rilascio sotto il nome dell'autore nella schermata iniziale, e nel Menu.

## [0.15.0] — 2026-12-31
### Aggiunto
- Verbi del tuffo (tuffarsi, buttarsi, saltare, nuotare, fare il bagno) nelle regole e nei due prompt: sono MOVE con
  direzione DOWN verso l'acqua, quindi il contratto dei comandi non cambia.
- Tre casi nel golden set e SR-048. Totale 51 test unitari.

## [0.14.0] — 2026-12-31
### Aggiunto
- Salvataggio automatico visibile: il Menu dice quando è avvenuto l'ultimo e avvisa se il browser non lo permette.
- Ripresa dalla schermata iniziale, con turno, stanza e data della partita, e pulsante "Nuova partita" con conferma.
- Avviso di versione beta: un aggiornamento può rendere inutilizzabile la partita salvata.
- Ogni salvataggio contiene un'impronta dello stato: se un aggiornamento cambia l'esito delle mosse il gioco lo segnala.
  Una partita non più leggibile si può scaricare prima di ricominciare; prima andava persa in silenzio.
- SR-046, SR-047, UI-012. Totale 50 test unitari e 12 prove dell'interfaccia.

## [0.13.1] — 2026-12-31
### Corretto
- Modello locale bloccato sulla prima frase su telefono. Riceveva a ogni frase tutto il prompt pensato per Claude: ora usa
  istruzioni brevi (`prompt/nlu-local.md`) e risponde con quattro campi, che il codice converte nel contratto.
- Un modello lento non ferma più il gioco: dopo 20 secondi il turno passa alle regole. All'attivazione una frase di prova
  dice subito se il dispositivo ce la fa.
- La prova di velocità mostra i secondi, si può interrompere e non parte mentre un modello si sta caricando.
- Avanzamento del download in italiano, con i MB scaricati; titolo su una riga sola nei telefoni.
### Aggiunto
- Banco di prova: interruttore "istruzioni brevi" per confrontarle con quelle complete.
- SR-044, SR-045, UI-011. Totale 48 test unitari e 11 prove dell'interfaccia.

## [0.13.0] — 2026-12-31
### Aggiunto
- "Elimina tutti i modelli" nel Menu: svuota in una volta la cache dei modelli locali, con conferma. Vale per tutte le app
  dello stesso sito, non tocca partita e preferenze.
- Il Menu mostra lo spazio occupato dal sito quando ci sono modelli scaricati.

## [0.12.0] — 2026-12-31
### Aggiunto
- Prova di velocità nel Menu: sei frasi fisse al motore attivo, la prima di riscaldamento. Riporta tempo mediano, frasi
  capite e, per i modelli locali, token al secondo. L'ultimo risultato di ogni motore resta in tabella.
- Il Menu segnala i modelli già scaricati, permette di eliminarli e dice per quale sito sono conservati.
- Changelog consultabile dal Menu, dagli stessi file del repo; la parte sulla storia è chiusa da un avviso spoiler.
- SPEC in inglese e completa: architettura, contratto, stato, mondo, requisiti d'interfaccia e rischi. Test in inglese.
- Prove dell'interfaccia nel repo (`npm run test:e2e`, UI-001 – UI-010) e test SR-038 – SR-043, fra cui uno che verifica
  che ogni requisito abbia un test e viceversa. Totale 46 test unitari e 10 prove dell'interfaccia.
### Modificato
- Catalogo locale rivisto su WebLLM 0.2.89: entrano Qwen3.5 0.8B (predefinito) e 2B, Ministral 3 3B; escono
  Qwen2.5 3B e Llama 3.2 3B. Corretti i pesi, prima sovrastimati.
- Ragionamento spento sui modelli ibridi; cambiando modello il precedente viene scaricato dalla memoria.
### Note
- Nessun modello locale è stato eseguito in questo ambiente: la scelta si basa su lingue dichiarate, peso e catalogo.

## [0.11.0] — 2026-12-31
### Aggiunto
- Schermata iniziale con banner, autore e scelta del motore (regole, Claude, modello locale). Ricorda l'ultima scelta,
  spiega perché un motore non è disponibile e rimanda alla versione su claude.ai o su GitHub Pages.
- Scegliendo il modello locale il download parte subito; nel frattempo interpretano le regole.
### Corretto
- Su claude.ai il parser Claude non aspetta più la funzione di download, che poteva ritardarlo fino a dieci secondi.
  Il primo comando attende che Claude sia pronto.
- Una risposta senza JSON non provoca più una seconda chiamata a carico di chi gioca.

## [0.10.0] — 2026-12-31
### Aggiunto
- Pubblicazione su GitHub Pages dalla cartella `docs/`: gioco in `index.html`, banco di prova in `banco.html`.
- Interprete a regole (`src/parsers/regole.ts`): riconosce i verbi del gioco senza modello né rete, conosce la lingua e
  non il mondo. È il predefinito fuori da claude.ai e la riserva quando Claude o il modello locale non rispondono.
- Collegamento ai sorgenti nell'intestazione e nel menu; licenza AGPL-3.0.
- Download del salvataggio anche fuori da claude.ai.
- Banner del README ridisegnato: cupo, con retino ordinato. Lo genera `scripts/banner.py`.
- SR-034 – SR-037. Totale 40 test.
### Modificato
- La build scrive in `docs/` invece che in `dist-web/`.
### Note
- I gesti distruttivi senza un luogo ("spezzo il sigillo") chiedono di riformulare, per non chiudere la partita per errore.

## [0.9.3] — 2026-09-22
### Modificato
- Versionamento separato in due flussi: `codice` (engine, parser, app, strumenti) e `storia`
  (mondo, testi, enigmi, finali), registrati in `versions.json` e in due changelog distinti.
- Il pacchetto sorgenti porta entrambe le versioni nel nome; dossier e menu dell'app le mostrano tutte e due.
- Convenzione di consegna fissata nel README: a ogni richiesta, sorgenti in zip versionato e artefatti aggiornati.

## [0.9.2] — 2026-09-22
### Corretto
- L'adattatore descriveva `sample` come un oggetto con il solo metodo `json`, mentre è una funzione
  con `json` come metodo. La forma testuale ora è dichiarata e usata per il recupero.
- Se il modello risponde con prosa o recinti markdown attorno al JSON, l'oggetto viene estratto
  (parser bilanciato, tollerante a graffe dentro le stringhe) invece di perdere il turno.
  Sui codici fatali non si riprova e non si spende una seconda chiamata.
- Quando tutti i tentativi falliscono, la riga di stato mostra esito e dettaglio reali del tentativo
  invece di un messaggio generico.
### Aggiunto
- Pulsante "Prova la connessione a Claude" nel menu: una chiamata minima che riporta la risposta
  o il codice d'errore esatto, per distinguere consenso negato, capability assente e risposta non conforme.
- SR-033 sul recupero del JSON e sul non riprovare dopo un codice fatale. Totale 36.

## [0.9.1] — 2026-09-22
### Modificato
- Catalogo dei modelli locali ordinato per peso e allargato verso il basso: Qwen2.5 0.5B (≈0,4 GB) e
  Llama 3.2 1B (≈0,7 GB) si aggiungono sotto l'1,1 GB di Qwen2.5 1.5B. Tolto Phi-3.5 mini, il più pesante.
- Le dimensioni restano approssimate e l'identificativo resta modificabile: il catalogo MLC cambia.

## [0.9.0] — 2026-09-22
### Aggiunto
- Banco di prova del parser locale (`src/web/bench.ts`, `dist-web/pietranera-bench.html`): pagina autonoma che
  carica un modello WebLLM, interpreta una frase singola e misura l'intero golden set.
  Riporta JSON valido, comando esatto, accordo per campo, quota risolta dalle regole, latenza mediana e 90° percentile,
  e segna in rosso ogni caso discorde con atteso e ottenuto affiancati.
- Interruttori per misurare i contributi: vincolo dello schema attivo o no, via rapida a regole attiva o no.
- Voce "prova a vuoto dell'interfaccia": motore fittizio, nessun download, per verificare pagina e tabella prima
  di scaricare un modello da un gigabyte.
- Esportazione dei risultati in JSON, con modello e impostazioni usate.
- `webllmLlm` accetta ora `vincolo = false` per generare senza schema.
- Build a due pagine (`npm run build:web` produce gioco e banco di prova).
### Note
- La pagina va aperta in locale: su claude.ai i pesi non sono scaricabili. Non esce nulla dal browser.
- Non è stata eseguita con un modello reale in questo ambiente: verificata con il motore fittizio.

## [0.7.1] — 2026-09-22
### Corretto
- Gettare il sigillo nel fossato poteva non produrre nulla: quando l'interprete invertiva i due argomenti di USE
  ("getto il sigillo nel fossato" letto come target "fossato", oggetto "sigillo"), l'engine rispondeva che non
  possedevi l'oggetto. Ora, se l'oggetto impugnato compare nel complemento, i due argomenti vengono scambiati.
- Accettati anche "fossa" e "spigolo" come bersagli, e USE del sigillo sul ponte senza complemento ora indica
  il fossato invece di rispondere che non c'è nulla in cui inserirlo. Non conclude la partita: il gesto resta esplicito.
### Modificato
- Master prompt v0.7.1: gettare, lanciare, buttare, immergere, spezzare, rompere, pulire e scaldare sono dichiarati
  esplicitamente come USE, con l'ordine degli argomenti fissato da un esempio.
- Quattro nuovi casi nel golden set, tutti su questi verbi.
### Test
- SR-028 (argomenti invertiti) e SR-029 (suggerimento sul ponte). Totale 32.

## [0.6.3] — 2026-09-22
### Corretto
- Su dispositivi touch la tastiera restava aperta dopo l'invio e copriva la scena appena scritta.
  Ora il campo perde il fuoco dopo ogni comando e la vista si riallinea sull'ultimo messaggio;
  su desktop il cursore resta nella riga di comando, come prima.

## [0.6.2] — 2026-09-22
### Corretto
- "Nuova partita" non funzionava nelle viste incorporate: la conferma usava `confirm()`, che lì è bloccato,
  quindi il pulsante non faceva nulla. Ora la conferma è nel pulsante stesso: il primo tocco chiede,
  il secondo esegue, e dopo sei secondi si annulla da sé. Stesso trattamento per la valutazione,
  che chiedeva conferma perché consuma utilizzo.
- Apertura e chiusura del menu resistono all'assenza dell'API `dialog`.

## [0.6.1] — 2026-09-22
### Modificato
- Interfaccia alleggerita: il testo occupa la pagina, corpo più grande e colonna di lettura stretta.
  Restano visibili solo la riga di comando e un pulsante Menu, che raccoglie partita, visualizzazione,
  scelta del parser e valutazione.
- Le uscite sono diventate collegamenti dentro l'ultima scena: si tocca "nord" nel testo invece di scriverlo.
  L'elenco compare sempre in coda all'ultimo messaggio, anche dopo una risposta che non descrive la stanza,
  così su telefono non serve mai la tastiera per muoversi.
- L'unica informazione di stato sempre a schermo è l'olio residuo, e solo a lanterna accesa.
  Turno e inventario si chiedono al gioco, come in un'avventura testuale.

## [0.6.0] — 2026-09-22
### Aggiunto
- Via rapida a regole (`src/fastparse.ts`): direzioni cardinali, salite e discese, "guarda" e "inventario"
  vengono riconosciuti da espressioni regolari e non raggiungono mai l'LLM. Risposta immediata e costo zero.
  Il riconoscimento richiede la corrispondenza dell'intera frase: qualsiasi frase con un oggetto o con due azioni
  resta all'interprete semantico.
- Collegamenti delle uscite nell'interfaccia: i bottoni sotto la scena producono direttamente il comando di movimento.
- Nuovo tier `regole` nella cascata, visibile in "Mostra comandi" e misurato dalla valutazione
  (riga "senza LLM"), così si sa quanta parte della partita non costa nulla.
- La via rapida si può disattivare nella cascata per misurare l'LLM da solo.
- Tre nuovi test (SR-025, SR-025b, SR-026), totale 29.
### Note
- I comandi da collegamento hanno `raw` fra parentesi e non entrano nel golden set: non sono linguaggio naturale.

## [0.4.0] — 2026-09-22
### Aggiunto
- Menu "Parser…" nell'app: scelta fra Claude su claude.ai (con livello di modello) e modello locale nel browser.
- Backend WebLLM (`src/parsers/webllm.ts`, `src/web/webllm-loader.ts`): il modello si scarica una volta e resta
  nella cache del browser, richiede WebGPU. La generazione è vincolata dal JSON Schema `Command`,
  quindi il JSON è valido per costruzione e non solo per istruzione.
- Catalogo di modelli candidati (Qwen2.5 1.5B e 3B, Llama 3.2 3B, Phi-3.5 mini) con identificativo modificabile,
  perché il catalogo MLC cambia nel tempo.
- Valutazione dentro la pagina: esegue i casi del golden set con il backend attivo e mostra validità,
  esattezza, accordo per campo e differenze. Con Claude chiede conferma, perché consuma utilizzo.
- Tier `local` nella cascata; gli adattatori esistenti si adeguano senza cambiare l'engine.
- Test SR-018, SR-019 (totale 21).
### Note
- Su claude.ai il modello locale non può funzionare: la pagina pubblicata non può scaricare i pesi.
  Per usarlo, scarica `pietranera.html` e aprilo dal tuo computer. L'interfaccia lo dice esplicitamente.
- WebLLM e i modelli locali non sono mai stati eseguiti in questo ambiente: nessuna GPU, nessun accesso al CDN dei pesi.
  Adattatore e interfaccia sono verificati solo con un motore simulato.

## [0.3.0] — 2026-09-22
### Aggiunto
- App web autosufficiente (`src/web/`, `npm run build:web` → `dist-web/pietranera.html`), pubblicata su claude.ai.
  Engine eseguito nel browser; parser cieco tramite la capability `sample` di claude.ai, con cascata
  `quick` → `default` e costo a carico di chi gioca, previo consenso alla prima chiamata.
- Adattatore `src/parsers/claudeai.ts`: prompt e input in un'unica richiesta, input del giocatore tra delimitatori,
  errori mappati a codici; i codici che rendono inutile l'escalation (consenso negato, limiti) fermano il parser.
- Salvataggio in locale nel browser, download del salvataggio e caricamento da file.
  Il formato è lo stesso della CLI: una partita dell'app può alimentare `eval harvest`.
- Opzione "Mostra comandi": per ogni turno, JSON sintetico, tier usato ed eventuali escalation.
- Comandi JSON diretti nel campo di input, per debug o quando il parser non è disponibile.
- Test SR-016, SR-017 (totale 19) e smoke test dell'app con capability simulate.
### Note
- Il prompt di sistema non è configurabile tramite `sample`: prompt e input viaggiano nello stesso messaggio.
- Le risposte identiche entro cinque minuti vengono riproposte dalla cache della piattaforma senza costo.

## [0.2.0] — 2026-09-22
### Aggiunto
- JSON Schema del contratto (`schema/command.schema.json`), generato dalle stesse costanti dell'engine (`src/schema.ts`, `npm run schema`).
- Orchestratore NLU con cascata di tier (`src/nlu.ts`): tier quick, escalation al tier default se il JSON non è valido o la confidence è sotto soglia.
- Adattatore Anthropic API (`src/parsers/anthropic.ts`): Haiku 4.5 come tier quick, Sonnet 5 come default, tool use forzato con lo schema come `input_schema`, temperatura 0.
- Golden set `evals/golden.jsonl` con 17 casi iniziali (`source: seed`, da rivedere) e CLI di valutazione `src/eval.ts`: `harvest` dal test drive, `run` via API, `score` campo per campo con tasso di escalation.
- Pulsante di download dello zip nel dossier di progetto.
- 8 nuovi test (SR-010 – SR-015), totale 17.
### Modificato
- Master prompt v0.2.0: uso preferenziale dello strumento `emit_command`; direzione e luogo compilati insieme quando entrambi presenti.
- `raw` viene sempre impostato dall'orchestratore, mai preso dall'output del modello.
- `norm` esportata dall'engine per condividere la normalizzazione con la valutazione.
### Note
- Il `cache_control` sul prompt di sistema è predisposto ma inefficace finché il prompt resta sotto la soglia minima di token per il caching del modello.
- Il comando `run` non è stato eseguito in questo ambiente (nessuna chiave API): validati solo orchestratore e scoring con modelli fittizi.

## [0.1.0] — 2026-09-22
### Aggiunto
- Engine FSM deterministico (`src/engine.ts`) con 7 stanze, 4 oggetti, 1 PNG, percorso di vittoria.
- Mondo di gioco separato dall'engine (`src/world.ts`), dati puri.
- CLI per il test drive in chat: `new`, `play`, `undo`, `state`. Salvataggio = log dei comandi, stato ricostruito per replay.
- Master prompt NLU completo (`prompt/nlu-prompt.md`) con regole ed esempi.
- 9 test unitari tracciati su SPEC.md (node:test).
### Modificato rispetto alla bozza di specifica
- Enum `direction`: corretto il refuso `SOUUH` → `SOUTH`.
- Aggiunta action `INVENTORY`.
- Aggiunto campo `raw` (input originale) per log e diagnosi del parser.
- `parameters.on` definito come secondo oggetto di USE.
- Il parser non riceve conoscenza del mondo: la risoluzione dei nomi è compito dell'engine.
