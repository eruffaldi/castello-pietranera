// Orchestrazione del NLU Layer: chiamata singola senza stato, con cascata di tier.
import { validate } from "./engine.js";
import { fastParse } from "./fastparse.js";
import { LOW_CONFIDENCE } from "./world.js";
import type { Command } from "./types.js";

export type Tier = "regole" | "quick" | "default" | "local";
/** Adattatore verso un LLM: riceve prompt di sistema e input, restituisce il candidato comando (non fidato). */
export type LlmCall = (tier: Tier, system: string, raw: string) => Promise<unknown>;

export interface Attempt { tier: Tier; outcome: "ok" | "invalid" | "low_confidence" | "error"; detail?: string; }
export interface ParseResult { command: Command; tier: Tier | null; attempts: Attempt[]; }

export async function parseWithCascade(
  raw: string, system: string, llm: LlmCall,
  tiers: Tier[] = ["quick", "default"], threshold = LOW_CONFIDENCE, viaRapida = true,
): Promise<ParseResult> {
  const attempts: Attempt[] = [];
  if (viaRapida) {
    const diretto = fastParse(raw);                              // spostamenti e comandi elementari: nessuna chiamata
    if (diretto) return { command: diretto, tier: "regole", attempts: [{ tier: "regole", outcome: "ok" }] };
  }
  for (let i = 0; i < tiers.length; i++) {
    const tier = tiers[i]!;
    const last = i === tiers.length - 1;
    let candidate: unknown;
    try { candidate = await llm(tier, system, raw); }
    catch (e) { attempts.push({ tier, outcome: "error", detail: String(e) }); continue; }
    const err = validate(candidate);
    if (err) { attempts.push({ tier, outcome: "invalid", detail: err }); continue; }
    const cmd = { ...(candidate as Command), raw };          // raw sempre dall'orchestratore, mai dal modello
    if (cmd.action !== "INVALID" && cmd.confidence < threshold && !last) {
      attempts.push({ tier, outcome: "low_confidence", detail: String(cmd.confidence) }); continue;
    }
    attempts.push({ tier, outcome: "ok" });
    return { command: cmd, tier, attempts };
  }
  return {
    command: { action: "INVALID", target: null, direction: null, parameters: {}, confidence: 0, raw },
    tier: null, attempts,
  };
}
