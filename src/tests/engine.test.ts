import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState, step, replay, validate, insight } from "../engine.js";
import { OIL_START } from "../world.js";
import type { Command } from "../types.js";

const c = (action: Command["action"], target: string | null = null, direction: Command["direction"] = null, on?: string): Command =>
  ({ action, target, direction, parameters: on ? { on } : {}, confidence: 0.95 });

const WALKTHROUGH: Command[] = [
  c("MOVE", null, "NORTH"), c("MOVE", null, "EAST"), c("TAKE", "lanterna"), c("EXAMINE", "mangiatoia"), c("TAKE", "acciarino"),
  c("USE", "acciarino", null, "lanterna"), c("MOVE", null, "WEST"), c("MOVE", null, "WEST"), c("EXAMINE", "altare"),
  c("TAKE", "chiave"), c("MOVE", null, "EAST"), c("MOVE", null, "NORTH"), c("USE", "chiave", null, "porta"),
  c("MOVE", null, "UP"), c("TAKE", "sigillo"), c("MOVE", null, "DOWN"), c("MOVE", null, "DOWN"), c("USE", "sigillo", null, "sarcofago"),
];

test("SR-001 contratto: rifiuta direction fuori enum (es. refuso SOUUH)", () => {
  assert.match(validate({ ...c("MOVE"), direction: "SOUUH" }) ?? "", /direction/);
  assert.equal(validate(c("LOOK")), null);
});
test("SR-002 confidence bassa: nessun cambio di stato, nessun turno", () => {
  const s0 = initialState();
  const r = step(s0, { ...c("MOVE", null, "NORTH"), confidence: 0.3 });
  assert.equal(r.consumedTurn, false); assert.equal(r.state.room, "ponte");
});
test("SR-003 porta della torre bloccata senza chiave", () => {
  const s = replay([c("MOVE", null, "NORTH"), c("MOVE", null, "NORTH")]);
  const r = step(s, c("MOVE", null, "UP"));
  assert.equal(r.state.room, "sala"); assert.match(r.text, /chiusa a chiave/);
});
test("SR-004 cripta inaccessibile senza lanterna accesa", () => {
  const s = replay([c("MOVE", null, "NORTH"), c("MOVE", null, "NORTH")]);
  assert.equal(step(s, c("MOVE", null, "DOWN")).state.room, "sala");
});
test("SR-005 oggetti nascosti non prendibili prima di EXAMINE", () => {
  const s = replay([c("MOVE", null, "NORTH"), c("MOVE", null, "WEST")]);
  assert.match(step(s, c("TAKE", "chiave")).text, /Non vedi/);
});
test("SR-006 MOVE con target stanza adiacente e direzione null", () => {
  const s = replay([c("MOVE", null, "NORTH")]);
  assert.equal(step(s, c("MOVE", "cappella")).state.room, "cappella");
});
test("SR-007 walkthrough completo raggiunge un finale", () => {
  assert.equal(replay(WALKTHROUGH).ended, "sigillo");
});
test("SR-008 determinismo: replay due volte = stesso stato", () => {
  assert.deepEqual(replay(WALKTHROUGH), replay(WALKTHROUGH));
});
test("SR-009 risoluzione alias con articolo e accenti", () => {
  const s = replay([c("MOVE", null, "NORTH"), c("MOVE", null, "EAST")]);
  assert.equal(step(s, c("TAKE", "la lanterna")).state.items.lanterna, "inventory");
});

const ACCENDI: Command[] = [c("MOVE", null, "NORTH"), c("MOVE", null, "EAST"), c("TAKE", "lanterna"),
  c("EXAMINE", "mangiatoia"), c("TAKE", "acciarino"), c("USE", "acciarino", null, "lanterna")];

test("SR-020 l'olio si consuma a lanterna accesa e la fiamma si spegne", () => {
  let s = replay(ACCENDI);
  const partenza = s.oil;
  assert.ok(partenza < OIL_START && s.flags.lanterna_accesa);
  for (let i = 0; i < partenza; i++) s = step(s, c("LOOK")).state;
  assert.equal(s.flags.lanterna_accesa, false);
});
test("SR-021 al buio nella cripta si può solo risalire", () => {
  let s = replay([...ACCENDI, c("MOVE", null, "WEST"), c("MOVE", null, "NORTH"), c("MOVE", null, "DOWN")]);
  assert.equal(s.room, "cripta");
  s = { ...s, flags: { ...s.flags, lanterna_accesa: false }, oil: 0 };
  assert.match(step(s, c("EXAMINE", "sarcofago")).text, /buio/i);
  assert.equal(step(s, c("MOVE", null, "UP")).state.room, "sala");
});
test("SR-022 finali distinti secondo l'azione finale", () => {
  const conSigillo = [...ACCENDI, c("MOVE", null, "WEST"), c("MOVE", null, "WEST"), c("EXAMINE", "altare"),
    c("TAKE", "chiave"), c("MOVE", null, "EAST"), c("MOVE", null, "NORTH"), c("USE", "chiave", null, "porta"),
    c("MOVE", null, "UP"), c("TAKE", "sigillo"), c("MOVE", null, "DOWN"), c("MOVE", null, "SOUTH"), c("MOVE", null, "SOUTH")];
  assert.equal(replay([...conSigillo, c("MOVE", null, "SOUTH")]).ended, "fuga");
  assert.equal(replay([...conSigillo, c("USE", "sigillo", null, "fossato")]).ended, "spezzato");
  assert.equal(replay([c("MOVE", null, "NORTH"), c("MOVE", null, "SOUTH"), c("MOVE", null, "SOUTH")]).ended, "abbandono");
});
test("SR-023 tre indizi osservati smascherano il siniscalco", () => {
  const base = [...ACCENDI, c("MOVE", null, "WEST"), c("MOVE", null, "WEST"), c("EXAMINE", "lapide"),
    c("MOVE", null, "EAST"), c("MOVE", null, "NORTH"), c("EXAMINE", "coppe")];
  const ignaro = replay(base);
  assert.equal(insight(ignaro), 2);
  assert.match(step(ignaro, c("TALK", "siniscalco")).text, /pietra più dura del tempo/);
  const informato = replay([...base, c("MOVE", null, "DOWN"), c("EXAMINE", "sarcofago"), c("MOVE", null, "UP")]);
  assert.equal(insight(informato), 3);
  assert.match(step(informato, c("TALK", "siniscalco")).text, /versavo io da bere/);
});
test("SR-024 spegnere la lanterna ferma il consumo; la giara ricarica", () => {
  let s = replay([...ACCENDI, c("USE", "lanterna")]);
  assert.equal(s.flags.lanterna_accesa, false);
  const prima = s.oil;
  s = step(s, c("LOOK")).state;
  assert.equal(s.oil, prima);
  s = replay([c("MOVE", null, "NORTH"), c("MOVE", null, "EAST"), c("TAKE", "lanterna"), c("EXAMINE", "paglia"), c("TAKE", "olio"), c("USE", "olio", null, "lanterna")]);
  assert.ok(s.oil > OIL_START);
});

test("SR-027 l'incisione sul sigillo richiede un gesto, non il solo esame", () => {
  const conSigillo = [...ACCENDI, c("MOVE", null, "WEST"), c("MOVE", null, "WEST"), c("EXAMINE", "altare"),
    c("TAKE", "chiave"), c("MOVE", null, "EAST"), c("MOVE", null, "NORTH"), c("USE", "chiave", null, "porta"),
    c("MOVE", null, "UP"), c("TAKE", "sigillo")];
  const s = replay(conSigillo);
  assert.ok(s.flags.lanterna_accesa);
  const solo = step(s, c("EXAMINE", "sigillo"));
  assert.equal(solo.state.flags.clue_incisione, undefined);
  assert.match(solo.text, /patina/);
  const scaldato = step(s, c("USE", "sigillo", null, "fiamma"));
  assert.equal(scaldato.state.flags.clue_incisione, true);
  assert.match(scaldato.text, /SERRA/);
  const spenta = { ...s, flags: { ...s.flags, lanterna_accesa: false } };
  assert.match(step(spenta, c("USE", "sigillo", null, "fiamma")).text, /fiamma per scaldarlo/);
});

const AL_PONTE_CON_SIGILLO: Command[] = [...ACCENDI, c("MOVE", null, "WEST"), c("MOVE", null, "WEST"),
  c("EXAMINE", "altare"), c("TAKE", "chiave"), c("MOVE", null, "EAST"), c("MOVE", null, "NORTH"),
  c("USE", "chiave", null, "porta"), c("MOVE", null, "UP"), c("TAKE", "sigillo"), c("MOVE", null, "DOWN"),
  c("MOVE", null, "SOUTH"), c("MOVE", null, "SOUTH")];

test("SR-028 USE con argomenti invertiti dall'interprete funziona comunque", () => {
  const s = replay(AL_PONTE_CON_SIGILLO);
  assert.equal(s.room, "ponte");
  assert.equal(step(s, c("USE", "fossato", null, "sigillo")).state.ended, "spezzato");
  assert.equal(step(s, c("USE", "sigillo", null, "fossato")).state.ended, "spezzato");
});
test("SR-029 sul ponte il sigillo senza complemento suggerisce, non conclude", () => {
  const r = step(replay(AL_PONTE_CON_SIGILLO), c("USE", "sigillo"));
  assert.equal(r.state.ended, null);
  assert.match(r.text, /acqua nera/);
});

const ALLA_CRIPTA: Command[] = [...ACCENDI, c("MOVE", null, "NORTH"), c("TAKE", "leva"), c("MOVE", null, "SOUTH"),
  c("MOVE", null, "WEST"), c("MOVE", null, "NORTH"), c("MOVE", null, "DOWN")];

test("SR-030 la fucina è raggiungibile dalle stalle e contiene la leva", () => {
  const s = replay([...ACCENDI, c("MOVE", null, "NORTH")]);
  assert.equal(s.room, "fucina");
  assert.equal(step(s, c("TAKE", "leva")).state.items.leva, "inventory");
  assert.match(step(s, c("EXAMINE", "scritta")).text, /NON TRATTIENE/);
});
test("SR-031 forzare il sarcofago con il sigillo libera il conte", () => {
  const conSigillo = [...ACCENDI, c("MOVE", null, "NORTH"), c("TAKE", "leva"), c("MOVE", null, "SOUTH"),
    c("MOVE", null, "WEST"), c("MOVE", null, "WEST"), c("EXAMINE", "altare"), c("TAKE", "chiave"),
    c("MOVE", null, "EAST"), c("MOVE", null, "NORTH"), c("USE", "chiave", null, "porta"), c("MOVE", null, "UP"),
    c("TAKE", "sigillo"), c("MOVE", null, "DOWN"), c("MOVE", null, "DOWN"), c("USE", "leva", null, "sarcofago")];
  assert.equal(replay(conSigillo).ended, "liberato");
});
test("SR-032 forzarlo senza sigillo è fatale", () => {
  const s = replay(ALLA_CRIPTA);
  assert.equal(s.room, "cripta");
  const r = step(s, c("USE", "leva", null, "coperchio"));
  assert.equal(r.state.ended, "imprigionato");
  assert.match(r.text, /si richiude/);
  assert.match(step(r.state, c("LOOK")).text, /conclusa/);
});
