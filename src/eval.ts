// CLI di valutazione del parser.
//   harvest <save.json> <golden.jsonl>          aggiunge i casi del test drive (reviewed:false)
//   run <golden.jsonl> <pred.jsonl> [tiers]     esegue il parser via API (richiede ANTHROPIC_API_KEY)
//   score <golden.jsonl> <pred.jsonl> [--reviewed]
import { readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import { score, harvest, type GoldenCase, type Prediction } from "./evalcore.js";
import { parseWithCascade, type Tier } from "./nlu.js";
import { anthropicLlm } from "./parsers/anthropic.js";
import type { Command } from "./types.js";

const readJsonl = <T>(f: string): T[] => existsSync(f)
  ? readFileSync(f, "utf8").split("\n").filter(l => l.trim()).map(l => JSON.parse(l) as T) : [];
const pct = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) + "%" : "n/d");

function report(golden: GoldenCase[], preds: Prediction[]) {
  for (const [label, set] of [["tutti", golden], ["rivisti", golden.filter(g => g.reviewed)]] as const) {
    const s = score(set, preds);
    console.log(`\n== ${label}: ${s.cases} casi ==`);
    if (!s.cases) continue;
    console.log(`validi ${pct(s.valid, s.cases)}  esatti ${pct(s.exact, s.cases)}  escalation ${pct(s.escalated, s.cases)}`);
    console.log(Object.entries(s.fields).map(([f, v]) => `${f} ${pct(v, s.cases)}`).join("  "));
    for (const m of s.mismatches) console.log(`  ✗ ${m.id} [${m.fields.join(",")}] ${m.raw}`);
  }
}

const [, , verb, a, b, c] = process.argv;
switch (verb) {
  case "harvest": {
    const log = (JSON.parse(readFileSync(a!, "utf8")) as { log: Command[] }).log;
    const add = harvest(log, readJsonl<GoldenCase>(b!));
    for (const g of add) appendFileSync(b!, JSON.stringify(g) + "\n");
    console.log(`Aggiunti ${add.length} casi a ${b} (da rivedere).`);
    break;
  }
  case "run": {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) { console.error("Imposta ANTHROPIC_API_KEY."); process.exit(1); }
    const tiers = (c ?? "quick,default").split(",") as Tier[];
    const system = readFileSync(new URL("../prompt/nlu-prompt.md", import.meta.url), "utf8");
    const golden = readJsonl<GoldenCase>(a!);
    const llm = anthropicLlm(key);
    const preds: Prediction[] = [];
    for (const g of golden) {
      const r = await parseWithCascade(g.raw, system, llm, tiers);
      preds.push({ id: g.id, command: r.command, tier: r.tier });
      process.stdout.write(".");
    }
    writeFileSync(b!, preds.map(p => JSON.stringify(p)).join("\n") + "\n");
    report(golden, preds);
    break;
  }
  case "score": report(readJsonl<GoldenCase>(a!), readJsonl<Prediction>(b!)); break;
  default: console.log("uso: node dist/eval.js harvest|run|score ...");
}
