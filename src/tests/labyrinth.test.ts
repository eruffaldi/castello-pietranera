import { test } from "node:test";
import assert from "node:assert/strict";
import { replay, step, usciteVisibili } from "../engine.js";
import { parseRegole } from "../parsers/regole.js";
import { OIL_START, ROOMS } from "../world.js";
import type { Direction } from "../types.js";

const play = (...sentences: string[]) => replay(sentences.map(parseRegole));
const say = (s: ReturnType<typeof replay>, ...sentences: string[]) => sentences.reduce((g, x) => step(g, parseRegole(x)).state, s);
const text = (s: ReturnType<typeof replay>, sentence: string) => step(s, parseRegole(sentence)).text;
const TOOLS = ["nord", "est", "prendi la lanterna", "fruga nella mangiatoia", "prendi l'acciarino"], JAR = ["cerca nella paglia", "prendi l'olio"];
const hall = (...extra: string[]) => play(...TOOLS, ...extra, "ovest", "nord", "accendi la lanterna");
const P = ["giù", "nord", "nord", "est", "est", "sud", "ovest"];

test("SR-057 the labyrinth is a consistent grid and its right way draws a P", () => {
  const at: Record<string, [number, number]> = { imbocco: [0, 0] }, queue = ["imbocco"];
  const move: Partial<Record<Direction, [number, number]>> = { NORTH: [0, 1], SOUTH: [0, -1], EAST: [1, 0], WEST: [-1, 0] };
  const back: Partial<Record<Direction, Direction>> = { NORTH: "SOUTH", SOUTH: "NORTH", EAST: "WEST", WEST: "EAST" };
  while (queue.length) {
    const id = queue.shift()!;
    for (const [d, e] of Object.entries(ROOMS[id]!.exits) as [Direction, { to: string; hiddenBy?: string }][]) {
      const m = move[d]; if (!m || e.hiddenBy) continue;
      const p: [number, number] = [at[id]![0] + m[0], at[id]![1] + m[1]];
      if (at[e.to]) assert.deepEqual(at[e.to], p, e.to); else { at[e.to] = p; queue.push(e.to); }
      assert.equal(ROOMS[e.to]!.exits[back[d]!]?.to, id, `${id} ${d} has no way back`);
    }
  }
  assert.equal(Object.keys(at).length, 13); assert.equal(new Set(Object.values(at).map(String)).size, 13);
  let s = hall(); const walked = P.map(x => (s = say(s, x)).room);
  assert.deepEqual(walked.map(r => at[r]), [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1], [1, 1]]);
  assert.equal(s.room, "cripta"); assert.match(text(say(hall(), "giù"), "guarda la p"), /si sale fino in cima, poi si gira intorno/);
});
test("SR-058 underground the flame burns twice as fast and wells splash oil away", () => {
  const s = hall(), entry = say(s, "giù");
  assert.equal(s.oil - entry.oil, 2); assert.equal(entry.oil - say(entry, "nord").oil, 2);
  const well = step(entry, parseRegole("est"));
  assert.equal(entry.oil - well.state.oil, 5); assert.match(well.text, /spruzzo/);
  assert.ok(say(hall(), ...P).oil >= 10);                         // enough for one or two mistakes without the jar
});
test("SR-059 when the light dies underground the jar relights it; without it the way out is always open", () => {
  const lost = { ...say(hall(...JAR), "giù", "nord", "nord"), oil: 2 };
  const dark = say(lost, "est");
  assert.equal(dark.flags.lanterna_accesa, false); assert.deepEqual(usciteVisibili(dark), ["UP"]);
  assert.equal(say(dark, "est").room, dark.room); assert.match(text(dark, "accendi la lanterna"), /non c'è più olio/);
  const relit = say(dark, "usa l'olio", "accendi la lanterna");
  assert.equal(relit.flags.lanterna_accesa, true); assert.ok(relit.oil >= OIL_START - 2); assert.equal(say(relit, "est").room, "gomito");
  assert.equal(say(dark, "su").room, "sala");
});
test("SR-060 the ghost waits at the fork and points the wrong way", () => {
  const fork = say(hall(), "giù", "nord", "nord");
  assert.match(text(fork, "guarda"), /ti indica il nord/); assert.match(text(fork, "parla con il fantasma"), /A nord, straniero/);
  assert.equal(ROOMS[say(fork, "nord").room]!.pozzo, true);
  const aware = { ...fork, flags: { ...fork.flags, clue_coppe: true, clue_lapide: true, clue_lettera: true } };
  assert.match(text(aware, "parla con il siniscalco"), /indicazioni sbagliate/);
});
test("SR-061 wells can be looked at safely; diving into one is the moat's ending", () => {
  const well = say(hall(), "giù", "est");
  assert.equal(say(well, "guarda il pozzo").ended, null); assert.equal(say(well, "vado al pozzo").ended, null);
  const dive = step(well, parseRegole("mi tuffo nel pozzo"));
  assert.equal(dive.state.ended, "tuffo"); assert.match(dive.text, /comunica con il fossato/);
});
