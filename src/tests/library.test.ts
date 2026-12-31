import { test } from "node:test";
import assert from "node:assert/strict";
import { insight, replay, step, usciteVisibili } from "../engine.js";
import { parseRegole } from "../parsers/regole.js";
import { parseWithCascade } from "../nlu.js";
import { impronta, leggi } from "../salvataggio.js";

const play = (...sentences: string[]) => replay(sentences.map(parseRegole));
const say = (s: ReturnType<typeof replay>, sentence: string) => step(s, parseRegole(sentence));
const LIBRARY = ["nord", "nord", "vado in libreria"];
const GET_LIGHT = ["nord", "est", "prendi la lanterna", "fruga nel fieno", "prendi l'acciarino", "ovest", "nord", "ovest"];

test("SR-051 the library lists its books and asks which one when the request is vague", () => {
  const s = play(...LIBRARY);
  assert.equal(s.room, "libreria");
  assert.match(say(s, "guarda i libri").text, /pietre.*porta.*corvo.*silenzio.*Zuppe.*Genealogia/);
  for (const vague of ["prendi il libro", "leggi un libro", "sfoglia i libri"]) assert.match(say(s, vague).text, /Quale\?|Sui dorsi/, vague);
  for (const [sentence, id] of [["prendi il libro dei corvi", "libro_corvo"], ["prendo il trattato sul silenzio", "libro_silenzio"],
    ["prendi zuppe per assediati", "libro_zuppe"], ["prendo il libro delle pietre", "libro_pietre"], ["tiro della buona educazione delle pietre", "libro_pietre"]] as const)
    assert.equal(say(s, sentence).state.items[id], "inventory", sentence);
});
test("SR-052 the page in the treatise is found only by reading or leafing through it", () => {
  const s = play(...LIBRARY);
  for (const useless of ["prendi il libro delle pietre", "guarda il libro delle pietre", "apri il libro delle pietre"]) {
    const r = say(s, useless);
    assert.equal(r.state.flags.clue_trattato, undefined, useless); assert.doesNotMatch(r.text, /SERRA/);
  }
  for (const useful of ["leggo il libro delle pietre", "sfoglia il trattato delle pietre"]) {
    const r = say(s, useful);
    assert.match(r.text, /PONE.*SERRA/); assert.equal(insight(r.state), 1);
  }
  const taken = say(s, "prendi il libro delle pietre").state;     // once in hand, "the book" is enough
  assert.match(say(taken, "sfoglio il libro").text, /PONE.*SERRA/);
});
test("SR-053 after the honey, taking the treatise is enough to find the page", () => {
  const s = play("nord", "nord", "mangio il miele", "ovest");
  const r = say(s, "prendi il libro delle pietre");
  assert.match(r.text, /Sarà il miele.*PONE.*SERRA/s); assert.equal(r.state.flags.clue_trattato, true);
  assert.doesNotMatch(say(s, "prendi il libro dei corvi").text, /miele/);
});
test("SR-054 one book opens a secret passage to the crypt, hidden until then and still dark", () => {
  const s = play(...LIBRARY);
  assert.deepEqual(usciteVisibili(s), ["EAST"]); assert.equal(say(s, "giù").state.room, "libreria");
  assert.doesNotMatch(say(s, "guarda").text, /giù/);
  const opened = say(s, "prendi il libro delle porte");
  assert.match(opened.text, /lo scaffale ruota/); assert.equal(opened.state.items.libro_porte, "libreria");
  assert.deepEqual(usciteVisibili(opened.state), ["EAST", "DOWN"]); assert.equal(say(opened.state, "giù").state.room, "libreria");
  const lit = play(...GET_LIGHT, "accendi la lanterna", "sfoglia cinquanta modi", "giù");
  assert.equal(lit.room, "cripta"); assert.equal(say(lit, "ovest").state.room, "libreria");
  const mainStairs = play(...GET_LIGHT, "accendi la lanterna", "est", "giù", "nord", "nord", "est", "est", "sud", "ovest");
  assert.equal(mainStairs.room, "cripta"); assert.deepEqual(usciteVisibili(mainStairs), ["EAST", "UP"]);
});
test("SR-055 reading is decided by the player's verb, not by the model, and works on anything", async () => {
  const model = async (_t: unknown, _s: unknown, raw: string) => ({ action: "EXAMINE", target: raw.includes("lapide") ? "lapide" : "libro delle pietre", direction: null, parameters: {}, confidence: 0.9, raw });
  const read = (await parseWithCascade("leggo il libro delle pietre", "sys", model)).command;
  assert.deepEqual([read.action, read.parameters.on], ["USE", "pagine"]);
  assert.equal((await parseWithCascade("osservo il libro delle pietre", "sys", model)).command.action, "EXAMINE");
  const grave = (await parseWithCascade("leggi la lapide", "sys", model)).command;
  assert.equal(step(play("nord", "ovest"), grave).state.flags.clue_lapide, true);
  assert.match(step(play(...LIBRARY), read).text, /SERRA/);
});
test("SR-056 adding new items to the world does not flag existing saves as changed", () => {
  const log = ["nord", "est", "prendi la lanterna"].map(parseRegole), s = replay(log);
  const old = ["acciarino:hidden", "chiave_ferro:hidden", "lanterna:inventory", "lettera:hidden", "leva:fucina", "olio:hidden", "sigillo:torre"].join(",");
  const file = (i: string) => JSON.stringify({ format: "pietranera-save", schema: 1, engineVersion: "0.16.0", log, impronta: i });
  assert.equal(leggi(file(`stalle|3|25||${old}||`)).stato, "valida");      // format used up to 0.16
  assert.equal(leggi(file(`stalle|3|25||${old.replace("inventory", "stalle")}||`)).stato, "cambiata");
  assert.equal(leggi(file(impronta(s))).stato, "valida"); assert.doesNotMatch(impronta(s), /libro/);
});
