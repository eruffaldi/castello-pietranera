import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState, step, replay, validate, insight } from "../engine.js";
import { OIL_START } from "../world.js";
import type { Command } from "../types.js";

const c = (action: Command["action"], target: string | null = null, direction: Command["direction"] = null, on?: string): Command =>
  ({ action, target, direction, parameters: on ? { on } : {}, confidence: 0.95 });

/** From the hall down through the labyrinth: the right way draws the letter P. */
const P_PATH: Command[] = (["DOWN", "NORTH", "NORTH", "EAST", "EAST", "SOUTH", "WEST"] as const).map(d => c("MOVE", null, d));

const WALKTHROUGH: Command[] = [
  c("MOVE", null, "NORTH"), c("MOVE", null, "EAST"), c("TAKE", "lanterna"), c("EXAMINE", "mangiatoia"), c("TAKE", "acciarino"),
  c("USE", "acciarino", null, "lanterna"), c("MOVE", null, "WEST"), c("MOVE", null, "WEST"), c("EXAMINE", "altare"),
  c("TAKE", "chiave"), c("MOVE", null, "EAST"), c("MOVE", null, "NORTH"), c("USE", "chiave", null, "porta"),
  c("MOVE", null, "UP"), c("TAKE", "sigillo"), c("MOVE", null, "DOWN"), ...P_PATH, c("USE", "sigillo", null, "sarcofago"),
];

test("SR-001 contract: rejects a direction outside the enum (e.g. the typo SOUUH)", () => {
  assert.match(validate({ ...c("MOVE"), direction: "SOUUH" }) ?? "", /direction/);
  assert.equal(validate(c("LOOK")), null);
});
test("SR-002 low confidence: no state change, no turn consumed", () => {
  const s0 = initialState();
  const r = step(s0, { ...c("MOVE", null, "NORTH"), confidence: 0.3 });
  assert.equal(r.consumedTurn, false); assert.equal(r.state.room, "ponte");
});
test("SR-003 tower door stays locked without the key", () => {
  const s = replay([c("MOVE", null, "NORTH"), c("MOVE", null, "NORTH")]);
  const r = step(s, c("MOVE", null, "UP"));
  assert.equal(r.state.room, "sala"); assert.match(r.text, /chiusa a chiave/);
});
test("SR-004 crypt is unreachable without a lit lantern", () => {
  const s = replay([c("MOVE", null, "NORTH"), c("MOVE", null, "NORTH")]);
  assert.equal(step(s, c("MOVE", null, "DOWN")).state.room, "sala");
});
test("SR-005 hidden items cannot be taken before EXAMINE", () => {
  const s = replay([c("MOVE", null, "NORTH"), c("MOVE", null, "WEST")]);
  assert.match(step(s, c("TAKE", "chiave")).text, /Non vedi/);
});
test("SR-006 MOVE accepts an adjacent room as target with null direction", () => {
  const s = replay([c("MOVE", null, "NORTH")]);
  assert.equal(step(s, c("MOVE", "cappella")).state.room, "cappella");
});
test("SR-007 full walkthrough reaches an ending", () => {
  assert.equal(replay(WALKTHROUGH).ended, "sigillo");
});
test("SR-008 determinism: replaying twice yields the same state", () => {
  assert.deepEqual(replay(WALKTHROUGH), replay(WALKTHROUGH));
});
test("SR-009 names resolve regardless of article, case and accents", () => {
  const s = replay([c("MOVE", null, "NORTH"), c("MOVE", null, "EAST")]);
  assert.equal(step(s, c("TAKE", "La Lantèrna")).state.items.lanterna, "inventory");
});

const LIGHT_LANTERN: Command[] = [c("MOVE", null, "NORTH"), c("MOVE", null, "EAST"), c("TAKE", "lanterna"),
  c("EXAMINE", "mangiatoia"), c("TAKE", "acciarino"), c("USE", "acciarino", null, "lanterna")];

test("SR-020 oil burns while the lantern is lit and the flame dies at zero", () => {
  let s = replay(LIGHT_LANTERN);
  const initialOil = s.oil;
  assert.ok(initialOil < OIL_START && s.flags.lanterna_accesa);
  for (let i = 0; i < initialOil; i++) s = step(s, c("LOOK")).state;
  assert.equal(s.flags.lanterna_accesa, false);
});
test("SR-021 in the dark crypt the only way is up", () => {
  let s = replay([...LIGHT_LANTERN, c("MOVE", null, "WEST"), c("MOVE", null, "NORTH"), ...P_PATH]);
  assert.equal(s.room, "cripta");
  s = { ...s, flags: { ...s.flags, lanterna_accesa: false }, oil: 0 };
  assert.match(step(s, c("EXAMINE", "sarcofago")).text, /buio/i);
  assert.equal(step(s, c("MOVE", null, "UP")).state.room, "sala");
});
test("SR-022 each concluding action leads to its own ending", () => {
  const withSeal = [...LIGHT_LANTERN, c("MOVE", null, "WEST"), c("MOVE", null, "WEST"), c("EXAMINE", "altare"),
    c("TAKE", "chiave"), c("MOVE", null, "EAST"), c("MOVE", null, "NORTH"), c("USE", "chiave", null, "porta"),
    c("MOVE", null, "UP"), c("TAKE", "sigillo"), c("MOVE", null, "DOWN"), c("MOVE", null, "SOUTH"), c("MOVE", null, "SOUTH")];
  assert.equal(replay([...withSeal, c("MOVE", null, "SOUTH")]).ended, "fuga");
  assert.equal(replay([...withSeal, c("USE", "sigillo", null, "fossato")]).ended, "spezzato");
  assert.equal(replay([c("MOVE", null, "NORTH"), c("MOVE", null, "SOUTH"), c("MOVE", null, "SOUTH")]).ended, "abbandono");
});
test("SR-023 three observed clues unmask the seneschal", () => {
  const base = [...LIGHT_LANTERN, c("MOVE", null, "WEST"), c("MOVE", null, "WEST"), c("EXAMINE", "lapide"),
    c("MOVE", null, "EAST"), c("MOVE", null, "NORTH"), c("EXAMINE", "coppe")];
  const unaware = replay(base);
  assert.equal(insight(unaware), 2);
  assert.match(step(unaware, c("TALK", "siniscalco")).text, /pietra più dura del tempo/);
  const informed = replay([...base, ...P_PATH, c("EXAMINE", "sarcofago"), c("MOVE", null, "UP")]);
  assert.equal(insight(informed), 3);
  assert.match(step(informed, c("TALK", "siniscalco")).text, /versavo io da bere/);
});
test("SR-024 putting out the lantern stops consumption; the jar refills it", () => {
  let s = replay([...LIGHT_LANTERN, c("USE", "lanterna")]);
  assert.equal(s.flags.lanterna_accesa, false);
  const before = s.oil;
  s = step(s, c("LOOK")).state;
  assert.equal(s.oil, before);
  s = replay([c("MOVE", null, "NORTH"), c("MOVE", null, "EAST"), c("TAKE", "lanterna"), c("EXAMINE", "paglia"), c("TAKE", "olio"), c("USE", "olio", null, "lanterna")]);
  assert.ok(s.oil > OIL_START);
});

test("SR-027 the engraving on the seal needs a deliberate gesture, not just a look", () => {
  const withSeal = [...LIGHT_LANTERN, c("MOVE", null, "WEST"), c("MOVE", null, "WEST"), c("EXAMINE", "altare"),
    c("TAKE", "chiave"), c("MOVE", null, "EAST"), c("MOVE", null, "NORTH"), c("USE", "chiave", null, "porta"),
    c("MOVE", null, "UP"), c("TAKE", "sigillo")];
  const s = replay(withSeal);
  assert.ok(s.flags.lanterna_accesa);
  const looked = step(s, c("EXAMINE", "sigillo"));
  assert.equal(looked.state.flags.clue_incisione, undefined);
  assert.match(looked.text, /patina/);
  const heated = step(s, c("USE", "sigillo", null, "fiamma"));
  assert.equal(heated.state.flags.clue_incisione, true);
  assert.match(heated.text, /SERRA/);
  const unlit = { ...s, flags: { ...s.flags, lanterna_accesa: false } };
  assert.match(step(unlit, c("USE", "sigillo", null, "fiamma")).text, /fiamma per scaldarlo/);
});

const AT_BRIDGE_WITH_SEAL: Command[] = [...LIGHT_LANTERN, c("MOVE", null, "WEST"), c("MOVE", null, "WEST"),
  c("EXAMINE", "altare"), c("TAKE", "chiave"), c("MOVE", null, "EAST"), c("MOVE", null, "NORTH"),
  c("USE", "chiave", null, "porta"), c("MOVE", null, "UP"), c("TAKE", "sigillo"), c("MOVE", null, "DOWN"),
  c("MOVE", null, "SOUTH"), c("MOVE", null, "SOUTH")];

test("SR-028 USE works even when the interpreter swaps its arguments", () => {
  const s = replay(AT_BRIDGE_WITH_SEAL);
  assert.equal(s.room, "ponte");
  assert.equal(step(s, c("USE", "fossato", null, "sigillo")).state.ended, "spezzato");
  assert.equal(step(s, c("USE", "sigillo", null, "fossato")).state.ended, "spezzato");
});
test("SR-029 on the bridge the seal without a destination hints instead of concluding", () => {
  const r = step(replay(AT_BRIDGE_WITH_SEAL), c("USE", "sigillo"));
  assert.equal(r.state.ended, null);
  assert.match(r.text, /acqua nera/);
});

const TO_CRYPT: Command[] = [...LIGHT_LANTERN, c("MOVE", null, "NORTH"), c("TAKE", "leva"), c("MOVE", null, "SOUTH"),
  c("MOVE", null, "WEST"), c("MOVE", null, "NORTH"), ...P_PATH];

test("SR-030 the forge is reachable from the stables and holds the lever and the warning", () => {
  const s = replay([...LIGHT_LANTERN, c("MOVE", null, "NORTH")]);
  assert.equal(s.room, "fucina");
  assert.equal(step(s, c("TAKE", "leva")).state.items.leva, "inventory");
  assert.match(step(s, c("EXAMINE", "scritta")).text, /NON TRATTIENE/);
});
test("SR-031 forcing the sarcophagus with the seal frees the count", () => {
  const withSeal = [...LIGHT_LANTERN.slice(0, -1), c("MOVE", null, "NORTH"), c("TAKE", "leva"), c("MOVE", null, "SOUTH"),
    c("MOVE", null, "WEST"), c("MOVE", null, "WEST"), c("EXAMINE", "altare"), c("TAKE", "chiave"),
    c("MOVE", null, "EAST"), c("MOVE", null, "NORTH"), c("USE", "chiave", null, "porta"), c("MOVE", null, "UP"),
    c("TAKE", "sigillo"), c("MOVE", null, "DOWN"), c("USE", "acciarino", null, "lanterna"), ...P_PATH, c("USE", "leva", null, "sarcofago")];
  assert.equal(replay(withSeal).ended, "liberato");
});
test("SR-032 forcing it without the seal is fatal", () => {
  const s = replay(TO_CRYPT);
  assert.equal(s.room, "cripta");
  const r = step(s, c("USE", "leva", null, "coperchio"));
  assert.equal(r.state.ended, "imprigionato");
  assert.match(r.text, /si richiude/);
  assert.match(step(r.state, c("LOOK")).text, /conclusa/);
});

test("SR-048 diving into the moat is a light-hearted death; approaching the water is harmless", () => {
  const bridge = initialState();
  const near = step(bridge, c("MOVE", "fossato"));
  assert.equal(near.state.ended, null); assert.match(near.text, /si tuffi/);
  const dive = step(bridge, c("MOVE", "acqua", "DOWN"));
  assert.equal(dive.state.ended, "tuffo"); assert.match(dive.text, /sette e mezzo/); assert.doesNotMatch(dive.text, /sigillo/);
  const withSeal = step(replay(AT_BRIDGE_WITH_SEAL), c("MOVE", "acqua nera", "DOWN"));
  assert.equal(withSeal.state.ended, "tuffo"); assert.match(withSeal.text, /sigillo.*vento/);
  const hall = replay([...LIGHT_LANTERN, c("MOVE", null, "WEST"), c("MOVE", null, "NORTH")]);
  assert.equal(step(hall, c("MOVE", "acqua", "DOWN")).state.room, "sala");   // never mistaken for the crypt stairs
});

const HALL: Command[] = [c("MOVE", null, "NORTH"), c("MOVE", null, "NORTH")];
test("SR-049 eating or drinking from the banquet is fatal, except for the honey", () => {
  const s = replay(HALL);
  for (const food of ["vino", "coppa", "arrosto", "pane"]) assert.equal(step(s, c("USE", food)).state.ended, "banchetto", food);
  const honey = step(s, c("USE", "miele"));
  assert.equal(honey.state.ended, null); assert.match(honey.text, /Sei un orso\?/);
  assert.match(step(honey.state, c("USE", "miele")).text, /smettere, orso/);
  assert.equal(step(initialState(), c("USE", "vino")).state.ended, null);    // only where the table is
});
test("SR-050 looking, smelling, touching or taking from the banquet is harmless and gives warnings", () => {
  const s = replay(HALL);
  for (const [food, hint] of [["vino", /mandorla amara/], ["pane", /topo/], ["arrosto", /bluastro/], ["miele", /non ha toccato/]] as const) {
    const r = step(s, c("EXAMINE", food));
    assert.equal(r.state.ended, null); assert.match(r.text, hint);
    assert.equal(step(s, c("TAKE", food)).state.ended, null);
  }
  assert.equal(step(s, c("EXAMINE", "coppe")).state.flags.clue_coppe, true);
  const vague = step(s, c("USE", "cibo"));
  assert.equal(vague.consumedTurn, false); assert.match(vague.text, /di preciso/);
  assert.equal(replay([c("MOVE", null, "NORTH"), c("MOVE", null, "EAST"), c("EXAMINE", "fieno")]).items.acciarino, "stalle");
});
