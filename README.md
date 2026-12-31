<p align="center"><a href="https://eruffaldi.github.io/castello-pietranera/"><img src="docs/banner.png" alt="Il Castello di Pietranera: un castello di notte sotto la luna velata, con uno spettro che regge una lanterna" width="100%"></a></p>

<p align="center"><a href="https://eruffaldi.github.io/castello-pietranera/"><b>Gioca nel browser</b></a> · <a href="https://claude.ai/artifact/UDZMSkidpgaXafz3ci53ow"><b>Versione con Claude</b></a></p>

# Il Castello di Pietranera

Avventura testuale ibrida: un LLM traduce il linguaggio naturale in comandi JSON (NLU Layer),
un engine a stati finiti deterministico li valida ed esegue (Engine Layer).

## Versionamento e consegna
Due flussi indipendenti in `versions.json`:
`codice` (engine, parser, app, strumenti, in `CHANGELOG-CODICE.md`) e
`storia` (mondo, testi, enigmi, finali, in `CHANGELOG-STORIA.md`).
A ogni intervento: si alza la versione del flusso toccato, si annota la voce nel changelog corrispondente,
si consegnano i sorgenti in zip versionato con entrambe le versioni nel nome e si aggiornano gli artefatti pubblicati.

## Uso
    make test                          # build + test in Docker
    npm test                           # oppure in locale (Node ≥ 20)
    node dist/cli.js new save.json
    node dist/cli.js play save.json '{"action":"MOVE","target":null,"direction":"NORTH","parameters":{},"confidence":0.95}'
    node dist/cli.js undo save.json
    node dist/cli.js state save.json

## App web su claude.ai
    npm run build:web      # genera docs/index.html, da pubblicare con le capability sample e downloads

## Via rapida
`src/fastparse.ts` risolve direzioni, `guarda` e `inventario` senza LLM; i bottoni delle uscite
producono lo stesso comando. Tutto il resto passa dall'interprete semantico.

## Banco di prova del parser
    npm run build:web      # produce anche docs/banco.html
Apri il file in locale: carica un modello, misura il golden set, esporta i risultati.
La voce "prova a vuoto" verifica l'interfaccia senza scaricare pesi.

## Parser locale (WebLLM)
Nella [versione online](https://eruffaldi.github.io/castello-pietranera/) o aprendo `docs/index.html`: Menu → Modello locale nel browser.
Serve un browser con WebGPU; i pesi si scaricano una volta e restano nella cache del browser.
Su claude.ai il download dei pesi è bloccato dalle regole della pagina pubblicata.

## Parser con modello economico
    npm run schema                                   # rigenera schema/command.schema.json
    node dist/eval.js harvest saves/partita.json evals/golden.jsonl
    ANTHROPIC_API_KEY=... node dist/eval.js run evals/golden.jsonl evals/pred-haiku.jsonl quick
    ANTHROPIC_API_KEY=... node dist/eval.js run evals/golden.jsonl evals/pred-cascata.jsonl quick,default
    node dist/eval.js score evals/golden.jsonl evals/pred-haiku.jsonl

Rivedere i casi del golden set e impostare `"reviewed": true` prima di usarli come riferimento.

## Struttura
    src/types.ts        contratto NLU ↔ engine
    src/world.ts        dati del mondo
    src/engine.ts       FSM pura, replay
    src/cli.ts          adattatore per il test drive
    src/schema.ts       JSON Schema del contratto
    src/nlu.ts          orchestratore con cascata di tier
    src/parsers/        adattatori LLM (Anthropic)
    src/eval*.ts        valutazione del parser
    evals/              golden set
    schema/             JSON Schema generato
    src/tests/          test tracciati su SPEC.md
    prompt/             master prompt NLU

## Protocollo del test drive in chat
- Modalità GIOCO (default): ogni messaggio è un comando; Claude produce il JSON secondo il master prompt,
  esegue l'engine e riporta l'output alla lettera.
- `#dev` passa alla modalità SVILUPPO, `#gioca` torna a giocare (replay dal log).
- `#salva` pubblica lo stato nell'artifact di salvataggio.

## Specifica, test e changelog
- [SPEC.md](SPEC.md): requisiti, contratto, mondo di gioco e rischi (in inglese).
- [CHANGELOG-STORIA.md](CHANGELOG-STORIA.md) e [CHANGELOG-CODICE.md](CHANGELOG-CODICE.md), consultabili anche dal Menu del gioco.
- `npm test` esegue i test unitari; `npm run build:web && npm run test:e2e` prova l'interfaccia in Chromium (serve Playwright).

## Licenza
Copyright (C) 2026 Emanuele Ruffaldi.

Codice, storia, testi e banner sono distribuiti con licenza **GNU AGPL v3** (`AGPL-3.0-only`), testo completo in
[LICENSE](LICENSE). Puoi usare, modificare e ridistribuire il gioco, ma chi distribuisce una versione modificata,
o la rende disponibile online, deve offrirne i sorgenti con la stessa licenza. Nessuna garanzia.

## Attribuzioni
- Modello locale: WebLLM (Apache-2.0), caricato da CDN solo se lo attivi.
- Font: EB Garamond, IM Fell English SC e IBM Plex Mono, caricati da Google Fonts; nel banner Pirata One e IBM Plex Mono. Tutti con licenza SIL OFL 1.1.
- Sviluppo: TypeScript (Apache-2.0), esbuild (MIT), @types/node (MIT).
