// Prova di velocità di un interprete: poche frasi libere, sempre le stesse, tempo per turno.
import { validate } from "./engine.js";
import type { LlmCall, Tier } from "./nlu.js";
import type { Command } from "./types.js";

/** Frasi che la via rapida non risolve; la prima scalda il motore e non conta. */
export const FRASI: { raw: string; action: Command["action"]; target: string }[] = [
  { raw: "guardo dentro la mangiatoia", action: "EXAMINE", target: "mangiatoia" },
  { raw: "prendi la chiave di ferro", action: "TAKE", target: "chiave di ferro" },
  { raw: "parlo con il fantasma", action: "TALK", target: "fantasma" },
  { raw: "getto il sigillo nel fossato", action: "USE", target: "sigillo" },
  { raw: "osservo la lapide", action: "EXAMINE", target: "lapide" },
  { raw: "apro la porta con la chiave", action: "USE", target: "chiave" },
];

export interface Esito { mediana: number; massimo: number; giuste: number; provate: number; errori: number; }

export function mediana(v: number[]): number {
  if (!v.length) return NaN;
  const s = [...v].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** Chiama direttamente l'interprete: niente via rapida, niente cascata, così si misura solo lui. */
export async function provaVelocita(
  llm: LlmCall, tier: Tier, system: string,
  avanzamento: (fatte: number, totale: number) => void = () => {}, ora: () => number = () => performance.now(),
): Promise<Esito> {
  const tempi: number[] = [];
  let giuste = 0, errori = 0;
  for (const [i, f] of FRASI.entries()) {
    avanzamento(i, FRASI.length);
    const t0 = ora();
    try {
      const c = await llm(tier, system, f.raw);
      if (i === 0) continue;
      tempi.push(ora() - t0);
      if (validate(c) === null && (c as Command).action === f.action && (c as Command).target?.toLowerCase() === f.target) giuste++;
    } catch (e) {
      if (i === 0) throw e;                                      // se non parte, inutile insistere
      errori++;
    }
  }
  return { mediana: mediana(tempi), massimo: tempi.length ? Math.max(...tempi) : NaN, giuste, provate: FRASI.length - 1, errori };
}

export const giudizio = (ms: number): string =>
  ms < 1000 ? "immediato" : ms < 3000 ? "scorrevole" : ms < 7000 ? "lento" : "troppo lento per giocare";
