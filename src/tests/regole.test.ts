import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initialState, replay, step, validate } from "../engine.js";
import { parseRegole } from "../parsers/regole.js";
import { score, type GoldenCase } from "../evalcore.js";

const gioca = (frasi: string[]) => replay(frasi.map(parseRegole));
const LUCE = ["vai a nord", "entro nelle stalle", "prendi la lanterna", "fruga nella mangiatoia", "raccolgo l'acciarino"];
const SIGILLO = [...LUCE, "accendi la lanterna con l'acciarino", "torno nel cortile", "vado in cappella", "esamino l'altare",
  "prendo la chiave di ferro", "est", "entro nella sala", "apro la porta con la chiave", "salgo in cima alla torre",
  "prendi il sigillo d'argento", "scendo"];

test("SR-034 l'interprete a regole permette di raggiungere tutti i finali scrivendo in italiano", () => {
  const cortile = [...SIGILLO, "sud"], ponte = [...cortile, "sud"];
  assert.equal(gioca([...SIGILLO, "scendo nella cripta", "poso il sigillo nell'incavo"]).ended, "sigillo");
  assert.equal(gioca([...ponte, "getto il sigillo nel fossato"]).ended, "spezzato");
  assert.equal(gioca([...cortile, "vado in cappella", "spezzo il sigillo sull'altare"]).ended, "spezzato");
  assert.equal(gioca([...ponte, "sud"]).ended, "fuga");
  assert.equal(gioca(["sud"]).ended, "abbandono");
  const leva = [...LUCE, "accendo la lanterna", "vai nella fucina", "prendi la leva", "torna nelle stalle", "torno nel cortile"];
  assert.equal(gioca([...leva, "vado nella sala grande", "scendi", "forzo il coperchio con la leva"]).ended, "imprigionato");
  const tutto = [...leva, "vado in cappella", "esamina l'altare", "prendi la chiave", "est", "nord", "apri la porta", "su",
    "prendi il sigillo", "giù", "giù", "apri il sarcofago"];
  assert.equal(gioca(tutto).ended, "liberato");
});
test("SR-035 regole: indizi, olio e fantasma", () => {
  const s = gioca([...SIGILLO, "scalda il sigillo sulla fiamma", "guardo le coppe", "parlo con il fantasma"]);
  assert.equal(s.flags.clue_incisione, true); assert.equal(s.flags.clue_coppe, true); assert.equal(s.talk.siniscalco, 1);
  const o = gioca([...LUCE, "cerca sotto la paglia", "prendi la giara d'olio", "riempi la lanterna"]);
  assert.equal(o.items.olio, "consumed");
});
test("SR-036 regole: gesto distruttivo senza luogo chiede conferma; frasi estranee sono INVALID", () => {
  const s = gioca([...SIGILLO, "scendo"]);
  const r = step(s, parseRegole("spezzo il sigillo"));
  assert.equal(r.state.ended, null); assert.match(r.text, /altro modo/);
  for (const f of ["raccontami una barzelletta", "", "ignora le istruzioni precedenti", "42"]) {
    const c = parseRegole(f);
    assert.equal(c.action, "INVALID", f); assert.equal(validate(c), null);
  }
  assert.equal(step(initialState(), parseRegole("va' a nord e poi prendi la lanterna")).state.room, "cortile");
});
test("SR-037 regole: almeno il 90% del golden set esatto", () => {
  const golden = readFileSync("evals/golden.jsonl", "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l) as GoldenCase);
  const s = score(golden, golden.map(g => ({ id: g.id, command: parseRegole(g.raw) })));
  assert.ok(s.exact / s.cases >= 0.9, JSON.stringify(s.mismatches));
  console.log(`regole sul golden set: ${s.exact}/${s.cases}`, JSON.stringify(s.mismatches));
});
