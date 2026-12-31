# SPEC: Il Castello di Pietranera

A dark-fantasy text adventure in Italian. An interpreter turns the player's sentence into a structured command;
a deterministic engine decides what happens. The game text is Italian; this document and the tests are in English.

## 1. Architecture

| Layer | Source | Responsibility |
|---|---|---|
| World | `src/world.ts` | Rooms, items, characters, texts. Pure data |
| Engine | `src/engine.ts` | Finite state machine. No I/O, no randomness. Only source of truth |
| Fast path | `src/fastparse.ts` | Directions, look and inventory, recognised by whole-sentence patterns |
| Interpreters | `src/parsers/` | Sentence to `Command`: rules, Claude on claude.ai, local WebLLM model, Anthropic API (evaluation only) |
| Cascade | `src/nlu.ts` | Fast path, then the engine's tiers in order, with validation and escalation |
| Web app | `src/web/` | Start screen, game, menu, benchmark page. Built into `docs/` as self-contained HTML |
| CLI | `src/cli.ts`, `src/eval.ts` | Play from a terminal, evaluate interpreters on the golden set |

Interpreters know the language, not the world: they never receive the map, the items or the game state.

## 2. Command contract

Published as `schema/command.schema.json`.

| Field | Type | Meaning |
|---|---|---|
| `action` | `LOOK` `MOVE` `TAKE` `USE` `EXAMINE` `TALK` `INVENTORY` `INVALID` | Player intent |
| `target` | string or null | Noun used by the player, without article |
| `direction` | `NORTH` `SOUTH` `EAST` `WEST` `UP` `DOWN` or null | For `MOVE` |
| `parameters.on` | string, optional | What `USE` acts upon |
| `confidence` | number in [0, 1] | How unambiguous the sentence is. Below 0.5 the engine asks to rephrase |
| `raw` | string | Original sentence, always set by the orchestrator |

Local models use `prompt/nlu-local.md` and a four-field reply (`action`, `target`, `direction`, `on`), converted to `Command` by code.

## 3. State and saves

`GameState` (schema 2) holds room, item locations, flags, dialogue counters, visited rooms, turn, oil and ending.
A save (schema 1) contains the list of commands plus code and story versions, never the state: the state is rebuilt by replay.
Undo removes the last command. The web app saves after every move in the browser storage of the site.
The game is in beta: an update may alter or break an old save. The fingerprint detects the former, validation the latter.

## 4. World

Twenty-one rooms: bridge, courtyard, stables, forge, chapel, great hall, library, tower, crypt and the twelve rooms of the labyrinth.
A secret passage links library and crypt, skipping the labyrinth. The tower needs the iron key;
the crypt needs a lit lantern. The lantern starts with 25 turns of oil and burns one per turn while lit; the jar adds 25.

Six clues: goblets, gravestone, letter, bound hands, engraving on the seal, page in the treatise. With three, the seneschal drops his mask
and the epilogue of the first two endings changes.

| Ending | Trigger |
|---|---|
| `sigillo` | Place the seal on the sarcophagus |
| `spezzato` | Throw the seal into the moat, or break it on the altar or the anvil |
| `liberato` | Force the sarcophagus with the lever while carrying the seal |
| `imprigionato` | Force it without the seal. A death, announced by the writing in the forge |
| `fuga` | Leave by the bridge carrying the seal |
| `abbandono` | Leave by the bridge without it |
| `tuffo` | Dive into the moat (`MOVE` towards the water, `DOWN`). A light-hearted, unexplained death |
| `banchetto` | Eat or drink from the table in the hall (`USE` of wine, roast or bread). The honey is safe |

Looking at, smelling, touching or taking the food is harmless; each dish except the honey carries a warning.

The library holds six oddly titled books. One hides the page that explains the seal: it is found by reading or leafing through the book
(`USE` on `pagine`), or simply by taking it after eating the honey. Another opens the passage. Exits marked `hiddenBy` stay invisible until discovered.

The labyrinth lies between the hall and the crypt. With north at the top, the right way (N, N, E, E, S, W) draws the P of Pietranera, as the
engraving at the entrance suggests. The other branches are three useless rooms and three wells.

```
           well    bottles
            |        |
           fork -- gallery -- elbow -- well
            |                   |
 shoes -- straight  [CRYPT] -- descent
            |                   |
         entrance -- well     chair
```

Underground the lantern burns two units per turn and a well costs three more. In the dark the player can only climb back to the hall, refill
or relight the lantern. The grate from the crypt to the hall opens only from inside. The ghost at the fork points north, towards a well.

## 5. User requirements

| ID | Requirement |
|---|---|
| UR-001 | The player interacts in free Italian |
| UR-002 | The world's behaviour is reproducible and verifiable |
| UR-003 | A game can be saved and resumed at any time |
| UR-004 | The game is playable in a browser with no account, key or installation |
| UR-005 | The player chooses the interpreter, including a local one that sends no sentence over the network |
| UR-006 | Mistakes are possible, but fatal ones are deliberate and announced in advance |
| UR-007 | Movement is immediate and free of charge |
| UR-008 | The player can measure and compare interpreters |
| UR-009 | The game is comfortable by touch and by keyboard |
| UR-010 | Author, licence, sources and changes are visible in the game |

## 6. System requirements

Verified by `npm test`. The test carries the same ID as the requirement.

| ID | Requirement | Traces to |
|---|---|---|
| SR-001 | The engine rejects commands that do not match the contract | UR-002 |
| SR-002 | Confidence below 0.5 changes no state and asks to rephrase | UR-001, UR-006 |
| SR-003 | Exits locked by a flag cannot be crossed | UR-002 |
| SR-004 | The crypt requires a lit lantern | UR-002 |
| SR-005 | Hidden items can be taken only after examining what conceals them | UR-002 |
| SR-006 | `MOVE` accepts an adjacent room as target | UR-001 |
| SR-007 | At least one complete path leads to an ending | UR-002 |
| SR-008 | The same log always yields the same state | UR-002, UR-003 |
| SR-009 | Names resolve regardless of article, case and accents | UR-001 |
| SR-010 | The JSON Schema matches the engine enums | UR-002 |
| SR-011 | Invalid output from the quick tier escalates to the next one | UR-001 |
| SR-012 | Confidence below threshold escalates; the last tier is accepted anyway | UR-001 |
| SR-012b | A sufficient quick tier does not escalate | UR-005 |
| SR-013 | If every tier fails the result is `INVALID` | UR-002 |
| SR-013b | `raw` comes from the orchestrator, never from the model | UR-002 |
| SR-014 | Evaluation reports validity, per-field agreement, exact matches and escalations | UR-008 |
| SR-015 | The golden set grows from play logs without synthetic entries or duplicates | UR-008 |
| SR-016 | Player text is separated from the prompt by explicit delimiters | UR-002 |
| SR-017 | The claude.ai adapter honours the tier and reports the error code | UR-005 |
| SR-018 | The local model's output is constrained by the `Command` schema | UR-005 |
| SR-019 | An empty or non-JSON local reply is an error handled by the cascade | UR-005 |
| SR-020 | Oil burns while the lantern is lit; at zero the flame dies | UR-002 |
| SR-021 | In the dark, underground, one can only climb back or relight the lantern | UR-006 |
| SR-022 | Each concluding action leads to its own ending | UR-002 |
| SR-023 | Three observed clues change the seneschal's behaviour | UR-002 |
| SR-024 | Putting out the lantern stops consumption; the jar refills it | UR-006 |
| SR-025 | Basic commands are resolved without an interpreter | UR-007 |
| SR-025b | Ambiguous sentences, or sentences with an object, are not captured by the fast path | UR-001 |
| SR-026 | The cascade uses the fast path, which can be disabled for measurements | UR-007, UR-008 |
| SR-027 | The engraving on the seal needs a deliberate gesture and a flame | UR-002 |
| SR-028 | `USE` tolerates swapped arguments | UR-001 |
| SR-029 | An ambiguous concluding action hints instead of concluding | UR-006 |
| SR-030 | The forge is reachable and holds the lever and the warning | UR-006 |
| SR-031 | Forcing the sarcophagus with the seal frees the count | UR-002 |
| SR-032 | Forcing it without the seal ends the game with death | UR-006 |
| SR-033 | JSON surrounded by text is recovered without a second paid call | UR-005 |
| SR-034 | Rules alone reach all eight endings from Italian sentences | UR-001, UR-004 |
| SR-035 | Rules cover clues, oil and dialogue | UR-001 |
| SR-036 | A destructive gesture without a place never concludes the game; unrelated sentences are `INVALID` | UR-006 |
| SR-037 | Rules solve at least 90% of the golden set | UR-001 |
| SR-038 | The speed test drops the warm-up and measures only the active interpreter | UR-008 |
| SR-039 | Reasoning is turned off on local models that have it | UR-005, UR-008 |
| SR-040 | After an ending, further commands change nothing | UR-002 |
| SR-041 | The epilogue depends on whether the player understood the pact | UR-002 |
| SR-042 | Published schema, versions, release date and changelogs match the code | UR-002, UR-010 |
| SR-043 | Every requirement has a test, every test a requirement, every user requirement a trace | UR-002 |
| SR-044 | Local models get short instructions and a minimal reply, mapped to the `Command` contract | UR-005, UR-009 |
| SR-045 | A slow interpreter is stopped at a time limit or on request | UR-005, UR-009 |
| SR-046 | Every save carries versions, date and a fingerprint of the resulting state | UR-003 |
| SR-047 | A save that an update changed or broke is detected and reported | UR-003 |
| SR-048 | Diving into the moat is fatal; approaching the water is not | UR-006 |
| SR-049 | Eating or drinking from the banquet is fatal, except for the honey | UR-006 |
| SR-050 | Looking at, smelling, touching or taking the food is harmless and warns; an unspecified meal asks what | UR-006 |
| SR-051 | The library lists its books; vague requests ask which one; titles, parts of titles and "book of…" are understood | UR-001 |
| SR-052 | The page in the treatise is found only by reading or leafing through it | UR-002 |
| SR-053 | After the honey, taking the treatise is enough to find the page | UR-002 |
| SR-054 | One book opens a passage to the crypt, invisible until then and subject to the same light rule | UR-002, UR-006 |
| SR-055 | Reading is decided by the player's verb, whatever the interpreter answers | UR-001 |
| SR-056 | Adding items to the world does not flag existing saves as changed | UR-003 |
| SR-057 | The labyrinth is a consistent grid, every way has a way back, and the right one draws a P | UR-002, UR-006 |
| SR-058 | Underground oil burns twice as fast and wells waste some; the right way is feasible without the jar | UR-006 |
| SR-059 | If the light dies underground the jar restores it, and the way out is always open | UR-006 |
| SR-060 | The ghost at the fork gives a wrong direction, and admits it once unmasked | UR-002 |
| SR-061 | Looking at a well is harmless; diving leads to the `tuffo` ending | UR-006 |

## 7. Interface requirements

Verified in Chromium by `npm run test:e2e`, with stand-ins for Claude and for the local model.

| ID | Requirement | Traces to |
|---|---|---|
| UI-001 | The start screen shows banner, author, version, release date and engine choice, and remembers the choice | UR-005, UR-010 |
| UI-002 | Engines the host cannot run are disabled, with a link to the version that has them | UR-004, UR-005 |
| UI-003 | If the chosen engine is missing or denied, the rules play the turn | UR-004 |
| UI-004 | Exits in the last scene are links that move without an interpreter | UR-007, UR-009 |
| UI-005 | A game survives a reload and can be saved to and loaded from a file; an invalid file changes nothing | UR-003 |
| UI-006 | Starting over needs a second tap; undo removes one move | UR-003, UR-006 |
| UI-007 | The speed test reports the active engine, keeps results for comparison and asks before spending Claude usage | UR-008 |
| UI-008 | Downloaded models are flagged, attributed to the site that stores them, and can be deleted one by one or all together without touching the game | UR-005 |
| UI-009 | The menu shows both changelogs, the source link and the licence; the story changelog stays folded behind a spoiler warning | UR-010 |
| UI-010 | On a phone nothing overflows and the keyboard closes after each command | UR-009 |
| UI-011 | A slow or stuck local model never blocks: elapsed time is visible, the speed test can be stopped, the rules take the turn | UR-005, UR-009 |
| UI-012 | Games are saved after every move; the start screen offers to resume or restart, states that updates may invalidate saves (beta) and reports it when it happens | UR-003, UR-010 |

## 8. Risks and mitigations

| Risk | Mitigation |
|---|---|
| The model invents objects or outcomes | Interpreters output intents only; the engine decides (SR-001, SR-005) |
| Malformed JSON or values outside the enums | Validation before any transition (SR-001); recovery and escalation (SR-011, SR-033) |
| A misread sentence ends the game | Confidence threshold (SR-002), hints and requests to rephrase (SR-029, SR-036), undo (UI-006) |
| Swapped `USE` arguments | Automatic swap when the held item is in the complement (SR-028) |
| Prompt injection from the player's sentence | Delimiters (SR-016), prompt rule 11, and an engine that accepts only the schema (SR-001) |
| Greedy patterns capture ambiguous sentences | Whole-sentence match on a closed set (SR-025b) |
| Player stranded without oil | Jar, lantern that can be put out, way back always open (SR-021, SR-024) |
| Death feels arbitrary | Warning in the forge (SR-030) and in the moat's description, on every poisoned dish (SR-050), dive distinct from approach (SR-048), undo (UI-006) |
| Lost game or incompatible save | Saves are logs rebuilt by replay (SR-008); fingerprint (SR-047) and notice (UI-012); file export (UI-005) |
| Claude unavailable, refused or rate limited | Rules take over (UI-003) |
| Unexpected cost for the player | Platform consent, quick tier first, one call per turn when it suffices (SR-012b, SR-033), confirmation before measurements (UI-007) |
| Local model unavailable or too slow | WebGPU detection (UI-002), trial sentence when loading, short instructions (SR-044), time limits (SR-045, UI-011), speed test (UI-007) |
| Model catalogue changes over time | Pinned WebLLM version; editable model identifier |
| Local models fill the disk | Flagged and deletable from the menu (UI-008) |
| Native dialogs blocked in embedded views | Two-tap confirmation inside the button (UI-006) |
| Specification and tests drift apart | Automatic traceability check (SR-043) |

## 9. Known limits

- No local model and no live Claude call has been run in the development environment: both are covered only by stand-ins.
  On a real phone (Android, December 2026) Qwen2.5 0.5B loaded in 7.4 s but did not answer the full prompt in a useful time, hence SR-044 and SR-045.
- Golden set labels were written by Claude and are not reviewed by a person (`reviewed: false`). The rules were tuned on some of
  them, so SR-037 is a regression guard, not a measure of accuracy on new sentences.
- Putting out and lighting the lantern share the same `USE` command: "spegni la lanterna" on an unlit lantern lights it.
