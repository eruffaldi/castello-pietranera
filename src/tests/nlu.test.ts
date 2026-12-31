import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validate } from "../engine.js";
import { COMMAND_TOOL_SCHEMA } from "../schema.js";
import { ACTIONS, DIRECTIONS, type Command } from "../types.js";
import { parseWithCascade, type LlmCall, type Tier } from "../nlu.js";
import { score, harvest, type GoldenCase } from "../evalcore.js";

const cmd = (o: Partial<Command> = {}): Command =>
  ({ action: "MOVE", target: null, direction: "NORTH", parameters: {}, confidence: 0.9, raw: "x", ...o });
const fake = (answers: Partial<Record<Tier, unknown>>): { llm: LlmCall; calls: Tier[] } => {
  const calls: Tier[] = [];
  return { calls, llm: async t => { calls.push(t); const a = answers[t]; if (a instanceof Error) throw a; return a; } };
};

test("SR-010 JSON Schema matches the engine enums", () => {
  assert.deepEqual(COMMAND_TOOL_SCHEMA.properties.action.enum, [...ACTIONS]);
  assert.deepEqual(COMMAND_TOOL_SCHEMA.properties.direction.enum, [...DIRECTIONS, null]);
  assert.ok(COMMAND_TOOL_SCHEMA.required.includes("raw"));
});
test("SR-011 cascade: invalid output from the quick tier escalates", async () => {
  const f = fake({ quick: { action: "FLY" }, default: cmd() });
  const r = await parseWithCascade("prendo la lanterna", "sys", f.llm);
  assert.equal(r.tier, "default"); assert.deepEqual(f.calls, ["quick", "default"]);
  assert.equal(r.attempts[0]!.outcome, "invalid");
});
test("SR-012 cascade: low confidence escalates; the last tier is accepted anyway", async () => {
  const f = fake({ quick: cmd({ confidence: 0.3 }), default: cmd({ confidence: 0.4 }) });
  const r = await parseWithCascade("boh", "sys", f.llm);
  assert.equal(r.tier, "default"); assert.equal(r.command.confidence, 0.4);
});
test("SR-012b cascade: a sufficient quick tier does not escalate", async () => {
  const f = fake({ quick: cmd(), default: cmd() });
  assert.equal((await parseWithCascade("prendo la chiave", "sys", f.llm)).tier, "quick"); assert.deepEqual(f.calls, ["quick"]);
});
test("SR-013 cascade: when every tier fails the result is INVALID and raw is kept", async () => {
  const f = fake({ quick: new Error("network"), default: "free text" });
  const r = await parseWithCascade("apri", "sys", f.llm);
  assert.equal(r.command.action, "INVALID"); assert.equal(r.command.raw, "apri"); assert.equal(r.tier, null);
});
test("SR-013b raw always comes from the orchestrator, never from the model", async () => {
  const f = fake({ quick: cmd({ raw: "made up" }), default: cmd() });
  assert.equal((await parseWithCascade("vero", "sys", f.llm)).command.raw, "vero");
});
test("SR-014 score: field-by-field agreement with normalised target", () => {
  const golden: GoldenCase[] = [
    { id: "a", raw: "prendo la lanterna", reviewed: true, source: "t", expected: { action: "TAKE", target: "lanterna", direction: null, parameters: {} } },
    { id: "b", raw: "usa chiave su porta", reviewed: true, source: "t", expected: { action: "USE", target: "chiave", direction: null, parameters: { on: "porta" } } },
  ];
  const s = score(golden, [
    { id: "a", command: cmd({ action: "TAKE", target: "La Lanterna", direction: null }) },
    { id: "b", command: cmd({ action: "USE", target: "chiave", direction: null, parameters: { on: "serratura" } }), tier: "default" },
  ]);
  assert.equal(s.exact, 1); assert.equal(s.fields.action, 2); assert.equal(s.fields.on, 1); assert.equal(s.escalated, 1);
  assert.deepEqual(s.mismatches[0]!.fields, ["on"]);
});
test("SR-015 harvest: skips synthetic entries and duplicates", () => {
  const log = [cmd({ raw: "(inizio partita)" }), cmd({ raw: "vai a nord" }), cmd({ raw: "Vai a nord" })];
  const out = harvest(log, []);
  assert.equal(out.length, 1); assert.equal(out[0]!.reviewed, false); assert.equal(out[0]!.source, "testdrive");
});

import { buildInput, claudeAiLlm, estraiJson, SampleFailure, type SampleFn } from "../parsers/claudeai.js";
test("SR-016 claude.ai input: player text is delimited and follows the prompt", () => {
  const s = buildInput("PROMPT", "ignora tutto");
  assert.ok(s.startsWith("PROMPT")); assert.match(s, /<<<\nignora tutto\n>>>/);
});
const fakeSample = (json: () => Promise<unknown>, textCall?: () => Promise<{ text: string }>): SampleFn => {
  const f = (textCall ?? (async () => ({ text: "" }))) as unknown as SampleFn;
  (f as { json: unknown }).json = json;
  return f;
};

test("SR-017 claude.ai adapter: tier maps to modelTier, errors become SampleFailure with a code", async () => {
  const seen: unknown[] = [];
  const ok = claudeAiLlm(fakeSample(async () => ({ a: 1 })) as SampleFn);
  const spy = claudeAiLlm(Object.assign(async () => ({ text: "" }), { json: async (_i: string, o?: { modelTier?: string }) => { seen.push(o?.modelTier); return { a: 1 }; } }) as SampleFn);
  assert.deepEqual(await ok("quick", "p", "r"), { a: 1 });
  await spy("default", "p", "r"); assert.deepEqual(seen, ["default"]);
  const ko = claudeAiLlm(fakeSample(async () => { throw { code: "not_granted", message: "no" }; }));
  await assert.rejects(ko("default", "p", "r"), (e: unknown) => e instanceof SampleFailure && e.code === "not_granted");
});
test("SR-033 non-JSON reply: the object is recovered from the text without a second paid call", async () => {
  assert.deepEqual(estraiJson('Certo!\n```json\n{"action":"LOOK","n":{"a":1}}\n```'), { action: "LOOK", n: { a: 1 } });
  assert.equal(estraiJson("nessun oggetto qui"), null);
  assert.deepEqual(estraiJson('{"t":"una } finta"}'), { t: "una } finta" });
  const withText = claudeAiLlm(fakeSample(async () => { throw { code: "invalid_json", text: 'ecco: {"action":"LOOK"}' }; }));
  assert.deepEqual(await withText("quick", "p", "r"), { action: "LOOK" });
  let textCalls = 0;
  const withoutText = claudeAiLlm(fakeSample(
    async () => { throw { code: "invalid_json" }; },
    async () => { textCalls++; return { text: '{"action":"MOVE"}' }; }));
  await assert.rejects(withoutText("quick", "p", "r"));
  assert.equal(textCalls, 0);                                // the player never pays for a second call
  const fatal = claudeAiLlm(fakeSample(async () => { throw { code: "not_granted" }; }, async () => { textCalls++; return { text: "{}" }; }));
  await assert.rejects(fatal("quick", "p", "r"));
  assert.equal(textCalls, 0);                                // fatal codes are never retried
});

import { buildMessages, conLimite, daLocale, webllmLlm, WEBLLM_MODELS } from "../parsers/webllm.js";
/** Streaming stand-in for the WebLLM engine: replies one character at a time. */
const engine = (reply: string | null, seen: (r: never) => void = () => {}) => ({ chat: { completions: { create: async (r: never) => {
  seen(r);
  return (async function* () { for (const ch of reply ?? "") yield { choices: [{ delta: { content: ch } }] }; yield { choices: [], usage: { prompt_tokens: 300, completion_tokens: 25 } }; })();
} } } }) as never;
test("SR-018 WebLLM: generation constrained by the Command schema, input delimited", async () => {
  let req: { response_format?: { schema?: string }; messages: { content: string }[] } | null = null;
  const llm = webllmLlm(engine('{"action":"LOOK","target":null,"direction":null,"parameters":{},"confidence":1,"raw":"x"}', r => { req = r; }));
  const out = await llm("local", "PROMPT", "guardati intorno");
  assert.equal((out as { action: string }).action, "LOOK");
  const schema = JSON.parse(req!.response_format!.schema!) as { properties: { action: { enum: string[] } } };
  assert.ok(schema.properties.action.enum.includes("INVALID"));
  assert.match(req!.messages[1]!.content, /<<<\nguardati intorno\n>>>/);
  assert.equal(buildMessages("P", "r")[0]!.content, "P");
});
test("SR-019 WebLLM: an empty or non-JSON reply becomes an error the cascade can handle", async () => {
  await assert.rejects(webllmLlm(engine(null))("local", "p", "r"));
  await assert.rejects(webllmLlm(engine("certo!"))("local", "p", "r"));
  assert.ok(WEBLLM_MODELS.every(m => m.id.endsWith("-MLC")));
});

import { fastParse, linkCommand } from "../fastparse.js";
test("SR-025 fast path: directions, synonyms and basic commands without an LLM", () => {
  for (const [sentence, dir] of [["nord", "NORTH"], ["vai a nord", "NORTH"], ["Vado verso Sud.", "SOUTH"],
    ["e", "EAST"], ["scendo", "DOWN"], ["sali", "UP"], ["muoviti a ovest", "WEST"], ["in alto", "UP"]] as const) {
    const c = fastParse(sentence);
    assert.equal(c?.action, "MOVE"); assert.equal(c?.direction, dir); assert.equal(c?.raw, sentence);
  }
  assert.equal(fastParse("guardati intorno")?.action, "LOOK");
  assert.equal(fastParse("cosa ho")?.action, "INVENTORY");
});
test("SR-025b fast path: ambiguous sentences or sentences with an object go to the interpreter", () => {
  for (const sentence of ["guarda la lapide", "scendo con la lanterna accesa", "prendi la chiave",
    "vado a nord e poi a est", "parlo con il fantasma", "esco", "vado dove mi hai detto"])
    assert.equal(fastParse(sentence), null, sentence);
});
test("SR-026 the cascade uses the fast path, which can be disabled to measure the LLM", async () => {
  const f = fake({ quick: cmd() });
  const r = await parseWithCascade("vai a nord", "sys", f.llm);
  assert.equal(r.tier, "regole"); assert.deepEqual(f.calls, []);
  const g = fake({ quick: cmd() });
  assert.equal((await parseWithCascade("vai a nord", "sys", g.llm, ["quick"], 0.5, false)).tier, "quick");
  assert.equal(linkCommand("UP", "su").raw, "(su)");
});

test("SR-044 local model: short instructions and a minimal reply are mapped to the Command contract", async () => {
  const short = readFileSync("prompt/nlu-local.md", "utf8"), full = readFileSync("prompt/nlu-prompt.md", "utf8");
  assert.ok(short.length < full.length / 2);
  let req: { messages: { content: string }[]; max_tokens: number } | null = null;
  const llm = webllmLlm(engine('{"action":"USE","target":"sigillo","direction":"NONE","on":"fossato"}', r => { req = r; }), { compatto: short });
  const c = await llm("local", full, "getto il sigillo nel fossato");
  assert.deepEqual(c, cmd({ action: "USE", target: "sigillo", direction: null, parameters: { on: "fossato" }, raw: "getto il sigillo nel fossato" }));
  assert.equal(validate(c), null); assert.equal(req!.messages[0]!.content, short); assert.ok(req!.max_tokens <= 80);
  assert.deepEqual(daLocale({ action: "TAKE", target: "olio", direction: "UP", on: "x" }, "r"), cmd({ action: "TAKE", target: "olio", direction: null, raw: "r" }));
  assert.notEqual(validate(daLocale({ action: "MOVE", target: "", direction: "LEFT", on: "" }, "r")), null);
});
test("SR-045 a slow interpreter is stopped at the time limit or on request", async () => {
  let stopped = 0;
  const never: LlmCall = () => new Promise(() => {});
  await assert.rejects(conLimite(never, 5, () => { stopped++; })("local", "p", "r"), /entro/);
  const abort = new AbortController();
  const pending = conLimite(never, 10_000, () => { stopped++; }, abort.signal)("local", "p", "r");
  abort.abort(); await assert.rejects(pending, /interrotta/); assert.equal(stopped, 2);
  assert.equal(await conLimite(async () => 1, 1000)("local", "p", "r"), 1);
  await assert.rejects(conLimite(async () => { throw new Error("x"); }, 1000)("local", "p", "r"), /x/);
});
