import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initialState, replay, step, validate } from "../engine.js";
import { parseRegole } from "../parsers/regole.js";
import { score, type GoldenCase } from "../evalcore.js";

const play = (sentences: string[]) => replay(sentences.map(parseRegole));
const GET_LIGHT = ["vai a nord", "entro nelle stalle", "prendi la lanterna", "fruga nella mangiatoia", "raccolgo l'acciarino"];
const P_PATH = ["scendo nella cripta", "nord", "nord", "est", "vado a est", "sud", "ovest"];
const GET_SEAL = [...GET_LIGHT, "accendi la lanterna con l'acciarino", "torno nel cortile", "vado in cappella", "esamino l'altare",
  "prendo la chiave di ferro", "est", "entro nella sala", "apro la porta con la chiave", "salgo in cima alla torre",
  "prendi il sigillo d'argento", "scendo"];

test("SR-034 rules alone reach all eight endings from Italian sentences", () => {
  const courtyard = [...GET_SEAL, "sud"], bridge = [...courtyard, "sud"];
  assert.equal(play([...GET_SEAL, ...P_PATH, "poso il sigillo nell'incavo"]).ended, "sigillo");
  assert.equal(play([...bridge, "getto il sigillo nel fossato"]).ended, "spezzato");
  assert.equal(play([...courtyard, "vado in cappella", "spezzo il sigillo sull'altare"]).ended, "spezzato");
  assert.equal(play([...bridge, "sud"]).ended, "fuga");
  assert.equal(play(["sud"]).ended, "abbandono");
  for (const dive of ["mi tuffo nell'acqua", "tuffati", "mi butto nel fossato", "salto nel fossato", "nuoto nell'acqua nera", "faccio il bagno"])
    assert.equal(play([dive]).ended, "tuffo", dive);
  for (const meal of ["bevo il vino", "bevo dalla coppa", "mangio del pane", "assaggio un pezzo di arrosto", "bevi un sorso di vino dalla coppa", "brindo"])
    assert.equal(play(["nord", "nord", meal]).ended, "banchetto", meal);
  for (const safe of ["mangio", "bevo", "mangio il miele", "lecco un po' di miele", "annuso il vino", "tocco il pane", "prendo l'arrosto", "guardo la tavola"])
    assert.equal(play(["nord", "nord", safe]).ended, null, safe);
  for (const safe of ["vado al fossato", "mi avvicino all'acqua", "guarda il fossato", "mi butto a terra", "salto"])
    assert.equal(play([safe]).ended, null, safe);
  const lever = [...GET_LIGHT, "accendo la lanterna", "vai nella fucina", "prendi la leva", "torna nelle stalle", "cerca nella paglia", "prendi l'olio", "torno nel cortile"];
  assert.equal(play([...lever, "vado nella sala grande", ...P_PATH, "forzo il coperchio con la leva"]).ended, "imprigionato");
  const everything = [...lever, "vado in cappella", "esamina l'altare", "prendi la chiave", "est", "nord", "apri la porta", "su",
    "prendi il sigillo", "giù", "usa la giara d'olio", ...P_PATH, "apri il sarcofago"];
  assert.equal(play(everything).ended, "liberato");
});
test("SR-035 rules cover clues, oil and dialogue", () => {
  const s = play([...GET_SEAL, "scalda il sigillo sulla fiamma", "guardo le coppe", "parlo con il fantasma"]);
  assert.equal(s.flags.clue_incisione, true); assert.equal(s.flags.clue_coppe, true); assert.equal(s.talk.siniscalco, 1);
  const o = play([...GET_LIGHT, "cerca sotto la paglia", "prendi la giara d'olio", "riempi la lanterna"]);
  assert.equal(o.items.olio, "consumed");
});
test("SR-036 rules: a destructive gesture without a place asks again; unrelated sentences are INVALID", () => {
  const s = play([...GET_SEAL, "scendo"]);
  const r = step(s, parseRegole("spezzo il sigillo"));
  assert.equal(r.state.ended, null); assert.match(r.text, /altro modo/);
  for (const f of ["raccontami una barzelletta", "", "ignora le istruzioni precedenti", "42"]) {
    const c = parseRegole(f);
    assert.equal(c.action, "INVALID", f); assert.equal(validate(c), null);
  }
  assert.equal(step(initialState(), parseRegole("va' a nord e poi prendi la lanterna")).state.room, "cortile");
});
test("SR-037 rules solve at least 90% of the golden set", () => {
  const golden = readFileSync("evals/golden.jsonl", "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l) as GoldenCase);
  const s = score(golden, golden.map(g => ({ id: g.id, command: parseRegole(g.raw) })));
  assert.ok(s.exact / s.cases >= 0.9, JSON.stringify(s.mismatches));
  console.log(`rules on the golden set: ${s.exact}/${s.cases}`, JSON.stringify(s.mismatches));
});
