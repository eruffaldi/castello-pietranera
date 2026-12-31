# SPEC — Il Castello di Pietranera

## Requisiti utente
- UR-001 Il giocatore interagisce in italiano libero.
- UR-002 Il comportamento del mondo è riproducibile e verificabile.
- UR-002b Si può sbagliare e restare senza luce; l'unico errore fatale è annunciato da un avvertimento leggibile in anticipo.
- UR-003 Una partita può essere salvata e ripresa in qualunque momento.
- UR-004 Il gioco è giocabile su claude.ai senza chiave API e senza installazioni.
- UR-004b Gli spostamenti sono immediati e non consumano utilizzo.
- UR-005 Il parser è sostituibile dall'utente, compreso un modello locale che non invia nulla in rete.

## Requisiti di sistema
| ID | Requisito | Test |
|---|---|---|
| SR-001 | L'engine rifiuta comandi non conformi al contratto JSON | SR-001 |
| SR-002 | Confidence < 0.5: nessun cambio di stato, richiesta di riformulazione | SR-002 |
| SR-003 | Le uscite bloccate da flag non sono attraversabili | SR-003 |
| SR-004 | La cripta richiede la lanterna accesa | SR-004 |
| SR-005 | Gli oggetti nascosti esistono solo dopo EXAMINE dello scenario | SR-005 |
| SR-006 | MOVE accetta un luogo adiacente come target | SR-006 |
| SR-007 | Esiste almeno un percorso completo alla vittoria | SR-007 |
| SR-008 | Stesso log ⇒ stesso stato (determinismo del replay) | SR-008 |
| SR-009 | I nomi vengono risolti ignorando articoli, maiuscole e accenti | SR-009 |
| SR-010 | Il JSON Schema pubblicato coincide con le enum dell'engine | SR-010 |
| SR-011 | Output non valido del tier quick attiva l'escalation | SR-011 |
| SR-012 | Confidence sotto soglia attiva l'escalation; il tier finale è accettato | SR-012, SR-012b |
| SR-013 | Se tutti i tier falliscono l'esito è INVALID; `raw` proviene solo dall'orchestratore | SR-013, SR-013b |
| SR-014 | La valutazione misura validità, accordo per campo, esattezza ed escalation | SR-014 |
| SR-015 | Il golden set si alimenta dal test drive senza voci sintetiche né duplicati | SR-015 |
| SR-016 | L'input del giocatore è separato dal prompt da delimitatori espliciti | SR-016 |
| SR-017 | L'adattatore claude.ai rispetta il tier e propaga il codice d'errore | SR-017 |
| SR-018 | Il backend locale vincola la generazione con lo schema Command | SR-018 |
| SR-019 | Una risposta vuota o non JSON del modello locale è un errore gestito dalla cascata | SR-019 |
| SR-020 | L'olio si consuma a lanterna accesa e la fiamma si spegne a zero | SR-020 |
| SR-021 | Al buio nella cripta l'unica azione possibile è risalire | SR-021 |
| SR-022 | Ogni azione conclusiva porta al proprio finale | SR-022 |
| SR-023 | Tre indizi osservati cambiano il comportamento del siniscalco | SR-023 |
| SR-024 | Spegnere la lanterna ferma il consumo; la giara ricarica | SR-024 |
| SR-025 | I comandi elementari sono risolti da regole, senza chiamare l'LLM | SR-025 |
| SR-025b | Le frasi ambigue o con oggetto non sono catturate dalle regole | SR-025b |
| SR-026 | La cascata usa la via rapida e la si può disattivare per la misura | SR-026 |
| SR-027 | L'incisione sul sigillo richiede un gesto deliberato e una fiamma | SR-027 |
| SR-028 | USE tollera l'inversione dei due argomenti da parte dell'interprete | SR-028 |
| SR-029 | Un'azione conclusiva ambigua suggerisce invece di concludere | SR-029 |
| SR-030 | La fucina è raggiungibile e contiene la leva e l'avvertimento | SR-030 |
| SR-031 | Forzare il sarcofago con il sigillo libera il conte | SR-031 |
| SR-032 | Forzarlo senza sigillo conclude la partita con la morte | SR-032 |
| SR-034 | Con le sole regole si raggiungono tutti i finali scrivendo in italiano | SR-034 |
| SR-035 | Le regole coprono indizi, olio e dialogo | SR-035 |
| SR-036 | Un gesto distruttivo senza luogo non conclude la partita; le frasi estranee sono INVALID | SR-036 |
| SR-037 | Le regole risolvono almeno il 90% del golden set | SR-037 |

## Rischi e mitigazioni
| Rischio | Mitigazione |
|---|---|
| L'LLM inventa oggetti o esiti | Il parser produce solo intenti; ogni esito è deciso dall'engine (SR-001, SR-005) |
| JSON malformato o fuori enum | Validazione strutturale prima di qualsiasi transizione (SR-001) |
| Interpretazione ambigua eseguita | Soglia di confidence (SR-002) |
| Perdita dello stato (reset container) | Salvataggio come log; replay deterministico (SR-008) |
| Salvataggio incompatibile dopo modifiche all'engine | Replay dal log invece del caricamento dello stato; SemVer sul contratto |
| Bias del parser nel test drive in chat (conosce il mondo) | Test drive = validazione del flusso; validazione NLU rimandata all'app standalone con parser cieco |
| Prompt injection dall'input del giocatore | Regola 11 del master prompt; l'engine accetta solo lo schema |
| Accuratezza insufficiente del modello economico | Cascata di tier (SR-011, SR-012); misura sul golden set (SR-014) |
| Etichette del golden set prodotte da Claude, non verificate | Campo `reviewed`; metriche riportate separatamente per i soli casi rivisti |
| Costo non controllato dell'escalation | Tasso di escalation misurato in valutazione (SR-014) |
| Prompt e input nello stesso messaggio (nessun system prompt con `sample`) | Delimitatori e regola 11 (SR-016); l'engine accetta solo lo schema |
| Costo a carico del giocatore | Consenso della piattaforma; tier quick di default; cache delle risposte identiche |
| Modello locale indisponibile (niente WebGPU, pesi non scaricabili su claude.ai) | Rilevamento e messaggio esplicito nel menu; il backend Claude resta disponibile |
| Identificativi del catalogo MLC soggetti a cambiamento | Campo modificabile per l'identificativo del modello |
| Giocatore bloccato senza olio | La giara nelle stalle ricarica; la lanterna si può spegnere; dalla cripta si risale sempre (SR-021) |
| Finale migliore non individuabile | Il siniscalco smascherato dichiara esplicitamente l'alternativa (SR-023) |
| Regole troppo avide che catturano frasi ambigue | Corrispondenza dell'intera frase e insieme chiuso di forme (SR-025b) |
| Dialoghi nativi (`confirm`, `dialog`) bloccati nelle viste incorporate | Conferma a due tocchi nel pulsante; apertura del menu con ripiego |
| Interprete che inverte gli argomenti di USE | Scambio automatico quando l'oggetto impugnato è nel complemento (SR-028) |
| Morte percepita come arbitraria | Avvertimento esplicito nella fucina (SR-030) e affordance dichiarata sul sarcofago; l'annullamento riporta indietro di un turno |
