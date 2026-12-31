// Salvataggio della partita: il registro dei comandi più un'impronta dello stato, per accorgersi
// se un aggiornamento del gioco fa andare diversamente una partita già giocata.
import { ENGINE_VERSION, replay, validate } from "./engine.js";
import { ROOMS, STORY_VERSION } from "./world.js";
import type { Command, GameState } from "./types.js";

export interface Save<M = unknown> {
  format: "pietranera-save"; schema: 1;
  engineVersion: string; storyVersion?: string;
  log: Command[]; meta?: M[];
  impronta?: string; salvata?: string;                           // assenti nei salvataggi fino alla 0.13.1
}
export type EsitoLettura<M = unknown> =
  | { stato: "assente" | "illeggibile" }
  | { stato: "valida" | "cambiata"; save: Save<M> };

/** Tutto ciò che conta della partita, in forma stabile. */
export function impronta(s: GameState): string {
  const ordina = (o: Record<string, unknown>) => Object.keys(o).sort().map(k => `${k}:${String(o[k])}`).join(",");
  return [s.room, s.turn, s.oil, s.ended ?? "", ordina(s.items), ordina(s.flags), ordina(s.talk)].join("|");
}

export function isSave(x: unknown): x is Save {
  const s = x as Save;
  return !!s && s.format === "pietranera-save" && s.schema === 1 && Array.isArray(s.log) && s.log.length > 0
    && s.log.every(c => validate(c) === null);
}

/** Aggiorna versioni, impronta e data: da chiamare a ogni salvataggio. */
export function sigilla<M>(s: Save<M>, adesso: Date = new Date()): Save<M> {
  return Object.assign(s, { engineVersion: ENGINE_VERSION, storyVersion: STORY_VERSION, impronta: impronta(replay(s.log)), salvata: adesso.toISOString() });
}

/** Legge un salvataggio e dice se, rigiocato oggi, porta ancora dove portava. */
export function leggi<M>(testo: string | null): EsitoLettura<M> {
  if (testo === null) return { stato: "assente" };
  try {
    const x: unknown = JSON.parse(testo);
    if (!isSave(x)) return { stato: "illeggibile" };
    const uguale = x.impronta === undefined || x.impronta === impronta(replay(x.log));
    return { stato: uguale ? "valida" : "cambiata", save: x as Save<M> };
  } catch { return { stato: "illeggibile" }; }
}

/** «turno 12, Cappella», per riconoscere la partita prima di riprenderla. */
export function riassunto(s: Save): string {
  const g = replay(s.log);
  return `turno ${g.turn}, ${g.ended ? "conclusa" : ROOMS[g.room]?.name ?? g.room}`;
}
