import { test } from "node:test";
import assert from "node:assert/strict";
import { ENGINE_VERSION } from "../engine.js";
import { STORY_VERSION } from "../world.js";
import { parseRegole } from "../parsers/regole.js";
import { leggi, riassunto, sigilla, type Save } from "../salvataggio.js";

const save = (...sentences: string[]): Save =>
  sigilla({ format: "pietranera-save", schema: 1, engineVersion: "", log: sentences.map(parseRegole) }, new Date("2026-12-31T11:00:00Z"));

test("SR-046 a save is stamped with versions, date and fingerprint, and reads back as valid", () => {
  const s = save("nord", "ovest", "esamina la lapide");
  assert.equal(s.engineVersion, ENGINE_VERSION); assert.equal(s.storyVersion, STORY_VERSION); assert.equal(s.salvata, "2026-12-31T11:00:00.000Z");
  assert.equal(leggi(JSON.stringify(s)).stato, "valida"); assert.equal(riassunto(s), "turno 3, Cappella");
  const { impronta: _, ...old } = s;                             // saves made before fingerprints are accepted
  assert.equal(leggi(JSON.stringify(old)).stato, "valida");
});
test("SR-047 a save that an update changed or broke is reported, never silently accepted", () => {
  const s = save("nord", "est");
  const changed = leggi(JSON.stringify({ ...s, impronta: s.impronta!.replace("stalle", "cappella") }));
  assert.equal(changed.stato, "cambiata"); assert.ok("save" in changed && changed.save.log.length === 2);
  assert.equal(leggi(null).stato, "assente");
  for (const broken of ["", "{", "{}", JSON.stringify({ ...s, schema: 2 }), JSON.stringify({ ...s, log: [] }),
    JSON.stringify({ ...s, log: [{ ...s.log[0], action: "FLY" }] })]) assert.equal(leggi(broken).stato, "illeggibile", broken);
});
