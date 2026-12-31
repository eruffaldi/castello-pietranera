import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ENGINE_VERSION, RELEASE_DATE, initialState, replay, step } from "../engine.js";
import { STORY_VERSION } from "../world.js";
import { COMMAND_JSON_SCHEMA } from "../schema.js";
import { parseRegole } from "../parsers/regole.js";

const read = (path: string) => readFileSync(path, "utf8");
const play = (sentences: string[]) => replay(sentences.map(parseRegole));

test("SR-040 once an ending is reached further commands change nothing", () => {
  const over = play(["sud"]);
  assert.equal(over.ended, "abbandono");
  const r = step(over, parseRegole("nord"));
  assert.deepEqual(r.state, over); assert.equal(r.consumedTurn, false);
});
test("SR-041 the epilogue depends on whether the player understood the pact", () => {
  const getSeal = ["nord", "est", "prendi la lanterna", "esamina la mangiatoia", "prendi l'acciarino", "ovest", "ovest",
    "esamina l'altare", "prendi la chiave", "est", "nord", "apri la porta", "su", "prendi il sigillo"];
  const clues = ["esamina lo scrittoio", "leggi la lettera", "giù", "guarda le coppe", "sud", "ovest", "esamina la lapide", "est", "sud"];
  const final = parseRegole("getto il sigillo nel fossato");
  const unaware = step(play([...getSeal, "giù", "sud", "sud"]), final), aware = step(play([...getSeal, ...clues]), final);
  assert.equal(unaware.state.ended, "spezzato"); assert.equal(aware.state.ended, "spezzato");
  assert.match(unaware.text, /per caso/); assert.match(aware.text, /non ceduto/);
});
test("SR-042 published schema, versions and changelogs are aligned with the code", () => {
  assert.deepEqual(JSON.parse(read("schema/command.schema.json")), JSON.parse(JSON.stringify(COMMAND_JSON_SCHEMA)));
  const versions = JSON.parse(read("versions.json")) as { codice: string; storia: string };
  assert.equal(versions.codice, ENGINE_VERSION); assert.equal(versions.storia, STORY_VERSION);
  assert.equal((JSON.parse(read("package.json")) as { version: string }).version, ENGINE_VERSION);
  const latest = /^## \[([\d.]+)\] — (\S+)/m.exec(read("CHANGELOG-CODICE.md"));
  assert.equal(latest?.[1], ENGINE_VERSION); assert.equal(latest?.[2], RELEASE_DATE);
  assert.equal(/^## \[storia ([\d.]+)\]/m.exec(read("CHANGELOG-STORIA.md"))?.[1], STORY_VERSION);
});
test("SR-043 every requirement in SPEC.md has a test and every test has a requirement", () => {
  const sources = [...readdirSync("src/tests").map(f => `src/tests/${f}`), ...readdirSync("e2e").map(f => `e2e/${f}`)];
  const tested = sources.flatMap(f => [...read(f).matchAll(/^\s*(?:await )?(?:test|check)\("((?:SR|UI)-\d+b?) /gm)].map(m => m[1]!));
  const specified = [...read("SPEC.md").matchAll(/^\| ((?:SR|UI)-\d+b?) \|/gm)].map(m => m[1]!);
  assert.deepEqual([...tested].sort(), [...specified].sort());
  const users = [...read("SPEC.md").matchAll(/^\| (UR-\d+) \|/gm)].map(m => m[1]!);
  const traced = new Set([...read("SPEC.md").matchAll(/^\| (?:SR|UI)-.*$/gm)].flatMap(m => m[0].match(/UR-\d+/g) ?? []));
  assert.deepEqual(users.filter(u => !traced.has(u)), []);
  assert.equal(initialState().schema, 2);
});
