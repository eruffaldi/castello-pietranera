// Salvataggio della partita: il registro dei comandi più un'impronta dello stato, per accorgersi
// se un aggiornamento del gioco fa andare diversamente una partita già giocata.
import { ENGINE_VERSION, replay, validate } from "./engine.js";
import { ITEMS, ROOMS, STORY_VERSION } from "./world.js";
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

const ordina = (o: Record<string, unknown>) => Object.keys(o).sort().map(k => `${k}:${String(o[k])}`).join(",");
const unisci = (s: GameState, items: Record<string, string>) => [s.room, s.turn, s.oil, s.ended ?? "", ordina(items), ordina(s.flags), ordina(s.talk)].join("|");
const solo = (o: Record<string, string>, f: (k: string) => boolean) => Object.fromEntries(Object.entries(o).filter(([k]) => f(k)));

/** Tutto ciò che conta della partita, in forma stabile. Solo gli oggetti spostati: aggiungerne di nuovi non cambia nulla. */
export const impronta = (s: GameState): string => `2|${unisci(s, solo(s.items, k => s.items[k] !== ITEMS[k]?.start))}`;

/** Confronto con l'impronta salvata; quelle fino alla 0.16 elencavano tutti gli oggetti allora esistenti. */
function stessa(salvata: string, s: GameState): boolean {
  if (salvata.startsWith("2|")) return salvata === impronta(s);
  const allora = new Set((salvata.split("|")[4] ?? "").split(",").map(x => x.split(":")[0]));
  return salvata === unisci(s, solo(s.items, k => allora.has(k)));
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
    const uguale = x.impronta === undefined || stessa(x.impronta, replay(x.log));
    return { stato: uguale ? "valida" : "cambiata", save: x as Save<M> };
  } catch { return { stato: "illeggibile" }; }
}

/** «turno 12, Cappella», per riconoscere la partita prima di riprenderla. */
export function riassunto(s: Save): string {
  const g = replay(s.log);
  return `turno ${g.turn}, ${g.ended ? "conclusa" : ROOMS[g.room]?.name ?? g.room}`;
}
