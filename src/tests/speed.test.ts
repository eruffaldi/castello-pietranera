import { test } from "node:test";
import assert from "node:assert/strict";
import { FRASI, giudizio, mediana, provaVelocita } from "../velocita.js";
import { fastParse } from "../fastparse.js";
import { parseRegole, regoleLlm } from "../parsers/regole.js";
import { webllmLlm, WEBLLM_MODELS, MODELLO_PREDEFINITO, type UsoLocale } from "../parsers/webllm.js";

test("SR-038 speed test: drops the warm-up, uses the median, counts correct answers and errors", async () => {
  let t = 0, n = 0;
  const durations = [9000, 100, 300, 200, 500, 400];
  const e = await provaVelocita(async (_t, _s, raw) => {
    t += durations[n++]!;
    if (n === 5) throw new Error("network");
    return parseRegole(raw);
  }, "local", "P", undefined, () => t);
  assert.equal(e.mediana, 250); assert.equal(e.massimo, 400);
  assert.equal(e.giuste, 4); assert.equal(e.errori, 1); assert.equal(e.provate, 5);
  await assert.rejects(provaVelocita(async () => { throw new Error("no"); }, "local", "P"));
  assert.ok(FRASI.every(f => fastParse(f.raw) === null));       // no sentence bypasses the model
  assert.equal((await provaVelocita(regoleLlm, "regole", "")).giuste, 5);
  assert.equal(mediana([3, 1, 2]), 2); assert.equal(giudizio(900), "immediato"); assert.equal(giudizio(8000), "troppo lento per giocare");
});
test("SR-039 local model: reasoning is off only where it exists, metrics are reported", async () => {
  const seen: ({ enable_thinking?: boolean } | undefined)[] = []; const usage: UsoLocale[] = [];
  const engine = { chat: { completions: { create: async (r: { extra_body?: { enable_thinking?: boolean } }) => {
    seen.push(r.extra_body);
    return (async function* () { yield { choices: [{ delta: { content: "{}" } }] }; yield { choices: [], usage: { prompt_tokens: 1000, completion_tokens: 40 } }; })();
  } } } } as never;
  await webllmLlm(engine, { modello: "Qwen3.5-0.8B-q4f16_1-MLC", misura: u => usage.push(u) })("local", "p", "r");
  await webllmLlm(engine, { modello: "Llama-3.2-1B-Instruct-q4f16_1-MLC" })("local", "p", "r");
  assert.deepEqual(seen, [{ enable_thinking: false }, undefined]); assert.equal(usage[0]!.completion_tokens, 40);
  assert.ok(WEBLLM_MODELS.some(m => m.id === MODELLO_PREDEFINITO));
});
