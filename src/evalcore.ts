// Valutazione del parser contro il golden set: accordo campo per campo.
import { norm, validate } from "./engine.js";
import type { Command } from "./types.js";

export type Expected = Pick<Command, "action" | "target" | "direction"> & { parameters: { on?: string } };
export interface GoldenCase { id: string; raw: string; expected: Expected; reviewed: boolean; source: string; }
export interface Prediction { id: string; command: unknown; tier?: string | null; }

const FIELDS = ["action", "target", "direction", "on"] as const;
type Field = (typeof FIELDS)[number];
const n = (v: unknown) => (typeof v === "string" ? norm(v) : v ?? null);
const get = (c: Expected | Command, f: Field) => (f === "on" ? c.parameters?.on ?? null : c[f]);

export interface Score {
  cases: number; valid: number; exact: number;
  fields: Record<Field, number>;
  escalated: number;
  mismatches: { id: string; raw: string; fields: Field[] }[];
}

export function score(golden: GoldenCase[], preds: Prediction[]): Score {
  const byId = new Map(preds.map(p => [p.id, p]));
  const s: Score = { cases: 0, valid: 0, exact: 0, fields: { action: 0, target: 0, direction: 0, on: 0 }, escalated: 0, mismatches: [] };
  for (const g of golden) {
    s.cases++;
    const p = byId.get(g.id);
    if (p?.tier === "default") s.escalated++;
    if (!p || validate(p.command)) { s.mismatches.push({ id: g.id, raw: g.raw, fields: [...FIELDS] }); continue; }
    s.valid++;
    const c = p.command as Command;
    const bad = FIELDS.filter(f => n(get(c, f)) !== n(get(g.expected, f)));
    for (const f of FIELDS) if (!bad.includes(f)) s.fields[f]++;
    if (bad.length === 0) s.exact++; else s.mismatches.push({ id: g.id, raw: g.raw, fields: bad });
  }
  return s;
}

/** Estrae dal log del test drive i casi nuovi per il golden set (da rivedere). */
export function harvest(log: Command[], existing: GoldenCase[]): GoldenCase[] {
  const seen = new Set(existing.map(g => norm(g.raw)));
  let k = existing.length;
  const out: GoldenCase[] = [];
  for (const c of log) {
    if (!c.raw || c.raw.startsWith("(")) continue;                 // voci sintetiche, es. "(inizio partita)"
    if (seen.has(norm(c.raw))) continue;
    seen.add(norm(c.raw));
    out.push({
      id: `g${String(++k).padStart(3, "0")}`, raw: c.raw, reviewed: false, source: "testdrive",
      expected: { action: c.action, target: c.target, direction: c.direction, parameters: c.parameters.on ? { on: c.parameters.on } : {} },
    });
  }
  return out;
}
