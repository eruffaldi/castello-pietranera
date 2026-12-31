// End-to-end checks of the web app in Chromium. Usage: npm run build:web && npm run test:e2e
// Needs Playwright (npx playwright install chromium). The local model and Claude are replaced by stand-ins.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const server = createServer((req, res) => {
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.end(readFileSync("docs/index.html"));
}).listen(0);
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();
const REPO = "https://github.com/eruffaldi/castello-pietranera";

/** Opens the app in a fresh profile. claude: undefined (plain website) | "ok" | "absent" | "denied". */
async function open({ claude, phone = false, gpu = false } = {}) {
  const context = await browser.newContext(phone ? devices["Pixel 7"] : {});
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", e => page.errors.push(e.message));
  await page.route(/fonts\.g/, r => r.abort());
  await page.route("**/web-llm@*/**", r => r.fulfill({ contentType: "application/javascript",
    headers: { "access-control-allow-origin": "*" }, body: FAKE_WEBLLM }));
  await page.addInitScript(({ claude, gpu }) => {
    Object.defineProperty(navigator, "gpu", { value: gpu ? {} : undefined, configurable: true });
    if (!gpu) delete Navigator.prototype.gpu, delete navigator.gpu;
    if (!claude) return;
    window.calls = 0;
    const sample = async () => ({ text: "" });
    sample.json = async () => {
      window.calls++;
      if (claude === "denied") throw { code: "not_granted", message: "no" };
      return { action: "MOVE", target: "cortile", direction: null, parameters: {}, confidence: 0.9, raw: "x" };
    };
    window.claude = { use: async name => (name === "sample" && claude !== "absent" ? sample : null) };
  }, { claude, gpu });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  return page;
}
const FAKE_WEBLLM = `export async function CreateMLCEngine(id, o) {
  const cache = await caches.open("webllm/model");
  await cache.put("https://huggingface.co/mlc-ai/" + id + "/resolve/main/params_shard_0.bin", new Response("x"));
  o.initProgressCallback({ text: "ok", progress: 1 });
  const answer = JSON.stringify({ action: "EXAMINE", target: "lapide", direction: "NONE", on: "" });
  return { unload: async () => { window.unloaded = true; }, interruptGenerate: () => { window.interrupted = true; },
    chat: { completions: { create: async () => {
      if (window.stuck) await new Promise(() => {});
      return (async function* () {
        yield { choices: [{ delta: { content: answer } }] };
        yield { choices: [], usage: { prompt_tokens: 300, completion_tokens: 25, extra: { prefill_tokens_per_s: 800, decode_tokens_per_s: 30 } } };
      })();
    } } } };
}`;
const say = async (page, sentence) => { await page.fill("#cmd", sentence); await page.click("#send"); await page.waitForTimeout(100); };
const scene = async page => (await page.locator(".scene").last().textContent()) ?? "";
const start = async page => page.click("#gioca");
const settled = page => page.waitForTimeout(200);

let failed = 0;
async function check(name, body) {
  try { await body(); console.log(`ok - ${name}`); }
  catch (e) { failed++; console.log(`not ok - ${name}\n  ${e.message}`); }
}

await check("UI-001 start screen shows banner, author, version, date and engine choice, and remembers the choice", async () => {
  const page = await open({ claude: "ok" });
  assert.ok(await page.locator("#intro img").evaluate(i => i.complete && i.naturalWidth > 0));
  assert.match(await page.innerText("#intro"), /di Emanuele Ruffaldi\s+Versione \d+\.\d+\.\d+, \d+ \p{L}+ \d{4}/u);
  assert.ok(await page.isChecked("[name=motore][value=claude]"));
  await page.check("[name=motore][value=regole]"); await start(page);
  assert.ok(await page.isHidden("#intro"));
  await page.reload({ waitUntil: "domcontentloaded" });
  assert.ok(await page.isChecked("[name=motore][value=regole]"));
});
await check("UI-002 engines the host cannot run are disabled and the other version is linked", async () => {
  const site = await open();
  assert.ok(await site.isDisabled("[name=motore][value=claude]"));
  assert.ok(await site.isDisabled("[name=motore][value=webllm]"));          // no WebGPU
  assert.match(await site.getAttribute("#link-claude a", "href"), /^https:\/\/claude\.ai\//);
  assert.ok(await site.isVisible("#link-claude")); assert.ok(await site.isHidden("#link-pages"));
  const claude = await open({ claude: "ok" });
  assert.ok(await claude.isDisabled("[name=motore][value=webllm]"));
  assert.ok(await claude.isHidden("#link-claude")); assert.ok(await claude.isVisible("#link-pages"));
});
await check("UI-003 when the chosen engine is missing or denied the rules play the turn", async () => {
  for (const claude of ["absent", "denied"]) {
    const page = await open({ claude });
    await settled(page); await start(page); await say(page, "entro nel cortile");
    assert.match(await scene(page), /^Cortile/, claude);
  }
  const working = await open({ claude: "ok" });
  await start(working); await say(working, "mi avventuro oltre l'arco"); await settled(working);
  assert.match(await scene(working), /^Cortile/); assert.equal(await working.evaluate(() => window.calls), 1);
});
await check("UI-004 exits in the last scene are links that move without an interpreter", async () => {
  const page = await open({ claude: "ok" });
  await start(page); await page.locator(".scene .exit", { hasText: "nord" }).click();
  assert.match(await scene(page), /^Cortile/); assert.equal(await page.evaluate(() => window.calls), 0);
  assert.equal(await page.locator(".turn:not(:last-child) .exit").count(), 0);
  const site = await open(); await start(site);
  for (const s of ["nord", "nord", "ovest"]) await say(site, s);
  const exits = () => site.locator(".scene .exit").allTextContents();
  assert.deepEqual(await exits(), ["est"]);                                  // a secret passage is not given away
  await say(site, "prendi il libro delle porte"); assert.deepEqual(await exits(), ["est", "giù"]);
});
await check("UI-005 a game survives a reload and can be saved to and loaded from a file", async () => {
  const page = await open();
  await start(page); await say(page, "nord");
  await page.reload({ waitUntil: "domcontentloaded" });
  assert.equal(await page.textContent("#gioca"), "Continua la partita");
  await start(page); assert.match(await scene(page), /^Cortile/);
  await page.click("#menu");
  const [file] = await Promise.all([page.waitForEvent("download"), page.click("#dl")]);
  const other = await open();
  await start(other); await other.click("#menu");
  await other.setInputFiles("#load", await file.path()); await settled(other);
  assert.match(await scene(other), /^Cortile/);
  await other.setInputFiles("#load", { name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") }); await settled(other);
  assert.match(await scene(other), /^Cortile/);                             // an invalid file changes nothing
});
await check("UI-006 a new game needs a second tap; undo removes one move", async () => {
  const page = await open();
  await start(page); await say(page, "nord"); await say(page, "est");
  await page.click("#menu"); await page.click("#undo");
  assert.match(await scene(page), /^Cortile/);
  await page.click("#menu"); await page.click("#new");
  assert.match(await scene(page), /^Cortile/);
  await page.click("#new"); assert.match(await scene(page), /^Ponte levatoio/);
});
await check("UI-007 speed test reports the active engine and keeps results for comparison", async () => {
  const page = await open({ gpu: true });
  await start(page); await page.click("#menu"); await page.click("#runvel"); await settled(page);
  assert.match(await page.textContent("#velout"), /^Regole: .* per frase/);
  await page.click("#loadmodel"); await settled(page); await page.click("#runvel"); await settled(page);
  const table = await page.innerText("#veltab");
  assert.match(table, /Regole/); assert.match(table, /Qwen3\.5 0\.8B/); assert.match(table, /800 \/ 30/);
  const claude = await open({ claude: "ok" });
  await start(claude); await claude.click("#menu"); await claude.click("#runvel");
  assert.equal(await claude.evaluate(() => window.calls), 0);               // spending usage needs a second tap
});
await check("UI-008 downloaded models are flagged, belong to this site and can be deleted one by one or all together", async () => {
  const page = await open({ gpu: true });
  await start(page); await page.click("#menu"); await page.click("#loadmodel"); await settled(page);
  assert.match(await page.locator("#model option:checked").textContent(), /già scaricato/);
  assert.match(await page.textContent("#cacheinfo"), /localhost/);
  await page.click("#delmodel"); await page.click("#delmodel"); await settled(page);
  assert.doesNotMatch(await page.locator("#model option:checked").textContent(), /già scaricato/);
  assert.ok(await page.evaluate(() => window.unloaded));
  assert.ok(await page.isHidden("#delall"));
  for (const id of ["Qwen2.5-0.5B-Instruct-q4f16_1-MLC", "Llama-3.2-1B-Instruct-q4f16_1-MLC"]) {
    await page.selectOption("#model", id); await page.click("#loadmodel"); await settled(page);
  }
  const cached = () => page.evaluate(async () => (await caches.has("webllm/model")) ? (await (await caches.open("webllm/model")).keys()).length : 0);
  assert.equal(await cached(), 2);
  await page.click("#delall"); assert.equal(await cached(), 2);              // the first tap only asks
  await page.click("#delall"); await settled(page);
  assert.equal(await cached(), 0); assert.ok(await page.isHidden("#delall"));
  await page.click("#close"); await say(page, "nord");                       // rules keep playing, game intact
  assert.match(await scene(page), /^Cortile/);
});
await check("UI-009 the menu shows both changelogs, story spoilers folded, the source link and the licence", async () => {
  const page = await open();
  await start(page); assert.equal(await page.getAttribute("#repo", "href"), REPO);
  await page.click("#menu"); await page.click("#changelog summary");
  await settled(page);
  assert.ok(await page.isHidden("#chstoria"));
  await page.click("#spoiler summary");
  const text = await page.innerText("#changelog");
  const { codice, storia } = JSON.parse(readFileSync("versions.json", "utf8"));
  assert.ok(text.includes(codice)); assert.ok(text.includes(storia));
  assert.match(await page.innerText("#panel"), /AGPL-3\.0/);
});
await check("UI-010 on a phone nothing overflows and the keyboard closes after each command", async () => {
  const page = await open({ phone: true });
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.equal(await overflow(), 0); await start(page); await say(page, "nord"); assert.equal(await overflow(), 0);
  assert.notEqual(await page.evaluate(() => document.activeElement?.id), "cmd");
  await page.click("#menu"); await page.click("#changelog summary");
  assert.ok(await page.evaluate(() => { const p = document.getElementById("panel"); return p.scrollWidth <= p.clientWidth; }));
  assert.deepEqual(page.errors, []);
});

await check("UI-011 a stuck local model never blocks: progress is visible, the test can be stopped, rules take the turn", async () => {
  const page = await open({ gpu: true });
  await page.clock.install(); await start(page);
  await page.click("#menu"); await page.click("#loadmodel"); await page.clock.runFor(200);
  await page.waitForFunction(() => /Modello attivo/.test(document.getElementById("why-webllm").textContent));
  await page.evaluate(() => { window.stuck = true; });
  await page.click("#runvel"); await page.clock.runFor(3000);
  assert.match(await page.textContent("#velout"), /frase 1 di 6… 3 s/);
  await page.click("#stopvel"); await page.waitForFunction(() => /interrotta/.test(document.getElementById("velout").textContent));
  assert.ok(await page.evaluate(() => window.interrupted)); assert.ok(await page.isEnabled("#runvel"));
  await page.click("#close"); await page.fill("#cmd", "entro nel cortile"); await page.click("#send");
  await page.clock.runFor(21000); await page.waitForFunction(() => /troppo lento/.test(document.getElementById("status").textContent));
  assert.match(await scene(page), /^Cortile/);
});

await check("UI-012 the start screen offers to resume or restart, states the beta limits and reports saves changed by an update", async () => {
  const page = await open();
  assert.match(await page.innerText("#intro"), /Versione beta.*aggiornamento/s); assert.ok(await page.isHidden("#ricomincia"));
  await start(page); await say(page, "nord"); await say(page, "ovest");
  await page.click("#menu"); assert.match(await page.textContent("#autosave"), /Salvata in automatico: \d/);
  const reload = () => page.reload({ waitUntil: "domcontentloaded" });
  const edit = f => page.evaluate(`(() => { const k = "pietranera.save", s = JSON.parse(localStorage.getItem(k)); (${f})(s); localStorage.setItem(k, JSON.stringify(s)); })()`);
  await reload(); assert.match(await page.textContent("#ripresa"), /turno 3, Cappella/);
  await edit("s => { s.impronta = 'x'; }"); await reload();
  assert.match(await page.textContent("#ripresa"), /ha cambiato/); await start(page); assert.match(await scene(page), /^Cappella/);
  await reload(); await page.click("#ricomincia"); assert.ok(await page.isVisible("#intro"));
  await page.click("#ricomincia"); assert.match(await scene(page), /^Ponte levatoio/);
  await edit("s => { s.log = [{ action: 'FLY' }]; }"); await reload();
  assert.match(await page.textContent("#ripresa"), /non è più leggibile/);
  const [copy] = await Promise.all([page.waitForEvent("download"), page.click("#vecchia")]);
  assert.match(readFileSync(await copy.path(), "utf8"), /FLY/);
  await start(page); assert.match(await scene(page), /^Ponte levatoio/); assert.deepEqual(page.errors, []);
});

await browser.close(); server.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
