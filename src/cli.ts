// Adattatore CLI per il test drive: il salvataggio è il log dei comandi, lo stato si ricostruisce per replay.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { ENGINE_VERSION, replay, step, validate, initialState } from "./engine.js";
import { STORY_VERSION } from "./world.js";
import type { Command } from "./types.js";

interface Save { format: "pietranera-save"; schema: 1; engineVersion: string; storyVersion?: string; log: Command[]; }

const [, , verb, file = "save.json", arg] = process.argv;
const load = (): Save => JSON.parse(readFileSync(file, "utf8")) as Save;
const store = (sv: Save) => writeFileSync(file, JSON.stringify(sv, null, 2));
const footer = (sv: Save) => { const s = replay(sv.log); return `\n[turno ${s.turn}, stanza: ${s.room}${s.flags.lanterna_accesa ? `, olio ${s.oil}` : ""}${s.ended ? `, FINALE: ${s.ended}` : ""}]`; };

switch (verb) {
  case "new": {
    const sv: Save = { format: "pietranera-save", schema: 1, engineVersion: ENGINE_VERSION, storyVersion: STORY_VERSION, log: [] };
    const look: Command = { action: "LOOK", target: null, direction: null, parameters: {}, confidence: 1, raw: "(inizio partita)" };
    const r = step(initialState(), look);
    sv.log.push(look); store(sv);
    console.log(r.text + footer(sv));
    break;
  }
  case "play": {
    if (!existsSync(file)) { console.error("Nessun salvataggio. Usa 'new'."); process.exit(1); }
    const sv = load();
    const cmd = JSON.parse(arg ?? "null") as Command;
    const err = validate(cmd);
    if (err) { console.log(`[errore di contratto] ${err}`); process.exit(2); }
    const r = step(replay(sv.log), cmd);
    sv.log.push(cmd); sv.engineVersion = ENGINE_VERSION; sv.storyVersion = STORY_VERSION; store(sv);
    console.log(r.text + footer(sv));
    break;
  }
  case "undo": {
    const sv = load(); sv.log.pop(); store(sv);
    console.log(`Annullato l'ultimo comando.${footer(sv)}`);
    break;
  }
  case "state": console.log(JSON.stringify(replay(load().log), null, 2)); break;
  default: console.log("uso: node dist/cli.js new|play|undo|state <save.json> ['<json comando>']");
}
