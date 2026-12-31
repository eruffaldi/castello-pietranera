// App web: engine nel browser; interprete a regole ovunque, Claude su claude.ai, modello locale via WebLLM.
import PROMPT from "../../prompt/nlu-prompt.md";
import PROMPT_LOCALE from "../../prompt/nlu-local.md";
import CHANGELOG_STORIA from "../../CHANGELOG-STORIA.md";
import CHANGELOG_CODICE from "../../CHANGELOG-CODICE.md";
import { ENGINE_VERSION, RELEASE_DATE, initialState, replay, step, validate } from "../engine.js";
import { parseWithCascade, type Attempt, type LlmCall, type Tier } from "../nlu.js";
import { claudeAiLlm, FATAL_CODES, type SampleFn } from "../parsers/claudeai.js";
import { ROOMS, STORY_VERSION } from "../world.js";
import { linkCommand } from "../fastparse.js";
import { parseRegole, regoleLlm } from "../parsers/regole.js";
import { leggi, riassunto, sigilla, type Save } from "../salvataggio.js";
import type { Command, GameState } from "../types.js";

interface Meta { tier: Tier | null; attempts: Attempt[]; }
type Partita = Save<Meta | null>;
interface Downloads { save(r: { filename: string; data: string }): Promise<unknown>; }
declare global { interface Window { claude?: { use(name: string): Promise<unknown> } } }

const KEY = "pietranera.save";
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const log = $("log"), form = $<HTMLFormElement>("form"), input = $<HTMLInputElement>("cmd"), status = $("status");
const showJson = $<HTMLInputElement>("showjson");

let save: Partita;
let claudeParser: LlmCall | null = null;
let sampleNs: SampleFn | null = null;
let localParser: LlmCall | null = null;
let downloads: Downloads | null = null;
let busy = false;
const touchDevice = window.matchMedia?.("(pointer: coarse)").matches ?? false;

/** Salvataggio automatico: a ogni mossa, in questo browser. */
function persist() {
  sigilla(save);
  try { localStorage.setItem(KEY, JSON.stringify(save)); $("autosave").textContent = `Salvata in automatico: ${quando(save.salvata)}.`; }
  catch { $("autosave").textContent = "Questo browser non permette il salvataggio automatico: usa Scarica salvataggio."; }
}
const quando = (iso?: string): string => {
  const d = new Date(iso ?? "");
  return Number.isNaN(d.getTime()) ? "data sconosciuta" : d.toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};
function fresh(): Partita {
  const look: Command = { action: "LOOK", target: null, direction: null, parameters: {}, confidence: 1, raw: "(inizio partita)" };
  return { format: "pietranera-save", schema: 1, engineVersion: ENGINE_VERSION, log: [look], meta: [null] };
}

function el(tag: string, cls: string, text: string) { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; }
/** Chiama `f` ogni secondo con i secondi trascorsi; restituisce come fermarlo. */
function orologio(f: (secondi: number) => void): () => void {
  const t0 = performance.now(), id = window.setInterval(() => f(Math.round((performance.now() - t0) / 1000)), 1000);
  return () => window.clearInterval(id);
}
function describeCmd(c: Command, m: Meta | null | undefined) {
  const parts = [c.action, c.target ?? "", c.direction ?? "", c.parameters.on ? `on=${c.parameters.on}` : "", `conf ${c.confidence.toFixed(2)}`];
  const tier = m ? (m.tier ?? "fallito") : "";
  const esc = m && m.attempts.length > 1 ? ` (${m.attempts.map(a => `${a.tier}:${a.outcome}`).join(", ")})` : "";
  return parts.filter(Boolean).join(" ") + (tier ? `  [${tier}${esc}]` : "");
}
const DIR_IT: Record<string, string> = { NORTH: "nord", SOUTH: "sud", EAST: "est", WEST: "ovest", UP: "su", DOWN: "giù" };

/** Nell'ultima scena le uscite sono collegamenti: un tocco, nessuna interpretazione, nessun costo. */
function sceneNode(text: string, s: GameState, attivo: boolean): HTMLElement {
  const uscite = Object.keys(ROOMS[s.room]?.exits ?? {}).map(d => [d, DIR_IT[d]!] as const);
  if (!attivo || s.ended || !uscite.length) return el("p", "scene", text);
  const i = text.lastIndexOf("Uscite: ");                        // l'elenco dell'engine diventa cliccabile
  const p = el("p", "scene", (i < 0 ? text + "\n\n" : text.slice(0, i)) + "Uscite: ");
  uscite.forEach(([dir, nome], k) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "exit"; b.textContent = nome;
    b.addEventListener("click", () => { if (!busy) apply(linkCommand(dir as never, nome), { tier: "regole", attempts: [] }); });
    p.append(b, document.createTextNode(k < uscite.length - 1 ? ", " : "."));
  });
  return p;
}

function addTurn(c: Command, m: Meta | null | undefined, text: string, s: GameState, attivo: boolean) {
  const turn = document.createElement("section");
  turn.className = "turn";
  if (c.raw && !c.raw.startsWith("(")) turn.append(el("p", "you", c.raw));
  turn.append(el("p", "json", describeCmd(c, m)));
  turn.append(sceneNode(text, s, attivo));
  log.append(turn);
}
function render() {
  log.replaceChildren();
  let s: GameState = initialState();
  save.log.forEach((c, i) => {
    const r = step(s, c); s = r.state;
    addTurn(c, save.meta?.[i], r.text, s, i === save.log.length - 1);
  });
  footer(s);
  requestAnimationFrame(() => log.lastElementChild?.scrollIntoView({ block: "start", behavior: "smooth" }));
  if (touchDevice) setTimeout(() => log.lastElementChild?.scrollIntoView({ block: "start" }), 350);   // dopo la chiusura della tastiera
}
function footer(s: GameState) {
  $("state").textContent = s.flags.lanterna_accesa ? `olio ${s.oil}` : "";
}
function apply(c: Command, m: Meta | null) {
  save.log.push(c); (save.meta ??= []).push(m); persist();
  render();
}

const COPY: Record<string, string> = {
  not_granted: "Hai negato l'uso di Claude per questa pagina. Ricarica per decidere di nuovo.",
  rate_limited: "Troppe richieste ravvicinate. Aspetta qualche secondo e riprova.",
  sampling_disabled: "L'uso di Claude è disattivato per questa vista.",
  session_expired: "Sessione scaduta. Ricarica la pagina.",
};

form.addEventListener("submit", async ev => {
  ev.preventDefault();
  const raw = input.value.trim();
  if (!raw || busy) return;
  if (raw.startsWith("{")) {                                       // comando JSON diretto (debug / senza parser)
    try {
      const c = { ...(JSON.parse(raw) as Command), raw };
      const err = validate(c);
      if (err) { status.textContent = `Comando non valido: ${err}`; return; }
      input.value = ""; apply(c, null); status.textContent = ""; return;
    } catch { status.textContent = "JSON non leggibile."; return; }
  }
  busy = true; input.disabled = true; status.textContent = "Interpreto…";
  const fermaOrologio = orologio(s => { if (s >= 2) status.textContent = `Interpreto… ${s} s`; });
  try {
    if (pref.backend === "claude" && !claudeParser) await claudePronto;   // il visualizzatore può rispondere in ritardo
    const { llm, tiers } = active();
    const r = await parseWithCascade(raw, PROMPT, llm, tiers);
    if (r.tier === null) {
      if (r.attempts.some(a => (a.detail ?? "").startsWith("TempoScaduto"))) {
        input.value = "";
        apply(parseRegole(raw), { tier: "regole", attempts: r.attempts });
        status.textContent = "Il modello locale è troppo lento su questo dispositivo: ho usato le regole.";
        return;
      }
      const fatal = [...FATAL_CODES].find(code => r.attempts.some(a => (a.detail ?? "").includes(`${code}:`)));
      const ultimo = r.attempts[r.attempts.length - 1];
      const motivo = fatal ? COPY[fatal] ?? `Parser non disponibile (${fatal}).`
        : `Il parser non ha risposto in modo utilizzabile (${ultimo?.outcome ?? "nessun tentativo"}: ${ultimo?.detail ?? "—"}).`;
      const riserva = parseRegole(raw);                          // il turno non si perde: decidono le regole
      status.textContent = `${motivo} Ho usato le regole.`;
      input.value = "";
      apply(riserva, { tier: "regole", attempts: r.attempts });
      return;
    }
    input.value = "";
    status.textContent = r.tier === "regole" && r.command.action === "INVALID"
      ? "Prova con: esamina, prendi, usa … su …, apri, parla con …, inventario." : "";
    apply(r.command, { tier: r.tier, attempts: r.attempts });
  } finally {
    fermaOrologio(); busy = false; input.disabled = false;
    // Su touch la tastiera coprirebbe la scena appena arrivata: si chiude e si torna a leggere.
    if (touchDevice) input.blur(); else input.focus();
  }
});

/** Conferma in pagina: nelle viste incorporate confirm() può essere bloccato e l'azione sparirebbe in silenzio. */
function conConferma(btn: HTMLButtonElement, domanda: string, serve: () => boolean, azione: () => void) {
  const etichetta = btn.textContent ?? "";
  let armato: number | undefined;
  const disarma = () => { window.clearTimeout(armato); armato = undefined; btn.textContent = etichetta; };
  btn.addEventListener("click", () => {
    if (!serve()) { disarma(); azione(); return; }
    if (armato !== undefined) { disarma(); azione(); return; }
    btn.textContent = domanda;
    armato = window.setTimeout(disarma, 6000);
  });
}

conConferma($<HTMLButtonElement>("new"), "Confermi? La partita va persa",
  () => save.log.length > 1,
  () => { save = fresh(); persist(); render(); chiudiMenu(); });
$("undo").addEventListener("click", () => { chiudiMenu(); if (save.log.length > 1) { save.log.pop(); save.meta?.pop(); persist(); render(); } });
showJson.addEventListener("change", () => document.body.classList.toggle("debug", showJson.checked));
$("load").addEventListener("change", async e => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  try {
    const l = leggi<Meta | null>(await f.text());
    if (!("save" in l)) throw new Error();
    save = l.save; save.meta ??= save.log.map(() => null); persist(); render();
    status.textContent = l.stato === "valida" ? "Partita caricata." : "Partita caricata, ma viene da una versione diversa: alcune mosse ora vanno in un altro modo.";
  } catch { status.textContent = "Il file non è un salvataggio di Pietranera valido."; }
  (e.target as HTMLInputElement).value = "";
});
async function scarica(filename: string, data: string) {
  if (!downloads) {                                              // pagina normale: download diretto dal browser
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return;
  }
  try { await downloads.save({ filename, data }); }
  catch (e) { const code = (e as { code?: string }).code; if (code !== "declined") status.textContent = `Salvataggio non riuscito (${code ?? "errore"}).`; }
}
$("dl").addEventListener("click", () => void scarica(`pietranera-partita-t${replay(save.log).turn}.json`, JSON.stringify(save, null, 2)));


// ---- Scelta del parser: Claude su claude.ai oppure modello locale WebLLM ----
import GOLDEN from "../../evals/golden.jsonl";
import { WEBLLM_MODELS, MODELLO_PREDEFINITO, conLimite, webllmLlm, type MlcEngine, type UsoLocale } from "../parsers/webllm.js";
import { avanzamento, eliminaDallaCache, eliminaTuttaLaCache, loadEngine, modelliInCache, spazioOccupato, webgpuAvailable } from "./webllm-loader.js";
import { FRASI, giudizio, provaVelocita } from "../velocita.js";
import { score, type GoldenCase, type Prediction } from "../evalcore.js";

const PREF = "pietranera.parser";
interface Pref { backend: "regole" | "claude" | "webllm"; tier: Tier; model: string; }
let pref: Pref = { backend: window.claude ? "claude" : "regole", tier: "quick", model: MODELLO_PREDEFINITO };
try { Object.assign(pref, JSON.parse(localStorage.getItem(PREF) ?? "{}") as Partial<Pref>); } catch { /* ignora */ }
if (pref.backend === "claude" && !window.claude) pref.backend = "regole";
const savePref = () => { try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch { /* ignora */ } };

const panel = $<HTMLDialogElement>("panel"), modelSel = $<HTMLSelectElement>("model"),
  modelId = $<HTMLInputElement>("modelid"), tierSel = $<HTMLSelectElement>("tier"),
  prog = $<HTMLProgressElement>("prog"), whyLocal = $("why-webllm"), whyClaude = $("why-claude");

/** Parser attivo e catena di tier da usare. */
function active(): { llm: LlmCall; tiers: Tier[] } {
  if (pref.backend === "webllm" && localParser) return { llm: conLimite(localParser, LIMITE_TURNO, fermaModello), tiers: ["local"] };
  if (pref.backend === "claude" && claudeParser) return { llm: claudeParser, tiers: pref.tier === "quick" ? ["quick", "default"] : ["default"] };
  return { llm: regoleLlm, tiers: ["regole"] };                  // sempre disponibile
}
function syncUi() {
  for (const r of document.querySelectorAll<HTMLInputElement>('input[name="backend"]')) r.checked = r.value === pref.backend;
  tierSel.value = pref.tier === "local" ? "quick" : pref.tier;
  modelId.value = pref.model;
  status.textContent = pref.backend === "webllm" && !localParser
    ? "Modello locale non ancora attivo: caricalo dal Menu. Intanto interpretano le regole." : "";
}
let engineLocale: MlcEngine | null = null, modelloAttivo = "";
const LIMITE_PROVA = 90_000, LIMITE_TURNO = 20_000;              // ms: prima frase, che scalda il motore; frasi successive
const fermaModello = () => { void engineLocale?.interruptGenerate?.(); };
const usi: UsoLocale[] = [];

/** Elenco dei modelli, con quelli già scaricati in evidenza. */
async function elencaModelli() {
  const gia = await modelliInCache();
  modelSel.replaceChildren(...WEBLLM_MODELS.map(m => new Option(`${m.label} (${gia.has(m.id) ? "già scaricato" : m.size})`, m.id)));
  modelSel.value = WEBLLM_MODELS.some(m => m.id === modelId.value) ? modelId.value : "";
  $("delmodel").hidden = !gia.has(modelId.value);
  $("delall").hidden = !gia.size;
  const byte = gia.size ? await spazioOccupato() : null;
  $("cacheinfo").textContent = `I modelli scaricati restano in questo browser, per il sito ${location.host || "locale"}.`
    + (byte ? ` Spazio occupato dal sito: ${(byte / 1e9).toFixed(2).replace(".", ",")} GB.` : "");
}
modelId.value = pref.model;
void elencaModelli();
modelId.addEventListener("change", () => void elencaModelli());
modelSel.addEventListener("change", () => { modelId.value = modelSel.value; void elencaModelli(); });
for (const r of document.querySelectorAll<HTMLInputElement>('input[name="backend"]'))
  r.addEventListener("change", () => { pref.backend = r.value as Pref["backend"]; savePref(); syncUi(); });
tierSel.addEventListener("change", () => { pref.tier = tierSel.value as Tier; savePref(); syncUi(); });
/** Alcune viste incorporate non espongono l'API dialog: in quel caso il pannello si apre comunque. */
const apriMenu = () => { if (typeof panel.showModal === "function") panel.showModal(); else panel.setAttribute("open", ""); };
const chiudiMenu = () => { if (typeof panel.close === "function") panel.close(); else panel.removeAttribute("open"); };
$("menu").addEventListener("click", apriMenu);
$("loadbtn").addEventListener("click", () => $<HTMLInputElement>("load").click());
$("close").addEventListener("click", chiudiMenu);

async function caricaModello() {
  const btn = $<HTMLButtonElement>("loadmodel");
  if (!webgpuAvailable()) { whyLocal.textContent = "Questo browser non espone WebGPU."; return; }
  btn.disabled = true; $<HTMLButtonElement>("runvel").disabled = true;
  prog.hidden = false; prog.removeAttribute("value"); whyLocal.textContent = "Avvio…";
  pref.model = modelId.value.trim(); pref.backend = "webllm"; savePref();
  try {
    localParser = null; await engineLocale?.unload?.(); engineLocale = null;     // un solo modello alla volta in memoria
    const inizio = performance.now();
    const engine = await loadEngine(pref.model, p => {
      if (p.progress > 0) prog.value = p.progress;
      whyLocal.textContent = `${avanzamento(p)}.`;
      if (!busy) status.textContent = `${avanzamento(p)}. Intanto interpretano le regole.`;
    });
    engineLocale = engine; modelloAttivo = pref.model;
    void elencaModelli();
    // Prima frase a vuoto: compila il necessario e dice subito se questo dispositivo ce la fa.
    const grezzo = webllmLlm(engine, { modello: pref.model, compatto: PROMPT_LOCALE, misura: u => usi.push(u) });
    prog.removeAttribute("value");
    const ferma = orologio(s => { whyLocal.textContent = `Provo il modello su questo dispositivo… ${s} s`; });
    const caricato = performance.now();
    try { await conLimite(grezzo, LIMITE_PROVA, fermaModello)("local", "", FRASI[0]!.raw); } finally { ferma(); }
    localParser = grezzo;
    const sec = (ms: number) => (ms / 1000).toFixed(1).replace(".", ",");
    whyLocal.textContent = `Modello attivo: caricato in ${sec(caricato - inizio)} s, prima frase in ${sec(performance.now() - caricato)} s.`;
    prog.hidden = true; syncUi();
  } catch (e) {
    prog.hidden = true;
    status.textContent = "Il modello locale non è utilizzabile qui: interpretano le regole. Dettagli nel Menu.";
    whyLocal.textContent = `Modello non attivato: ${(e as Error).message}.${window.claude ? " Su claude.ai il download dei pesi è bloccato: gioca su GitHub Pages." : ""}`;
  } finally { btn.disabled = false; $<HTMLButtonElement>("runvel").disabled = false; }
}
$("loadmodel").addEventListener("click", () => void caricaModello());

async function eseguiValutazione(btn: HTMLButtonElement) {
  const out = $("evalout");
  const { llm, tiers } = active();
  const golden = GOLDEN.split("\n").filter(l => l.trim()).map(l => JSON.parse(l) as GoldenCase);
  btn.disabled = true; out.hidden = false;
  const preds: Prediction[] = [];
  for (const g of golden) {
    out.textContent = `Caso ${preds.length + 1}/${golden.length}: ${g.raw}`;
    const r = await parseWithCascade(g.raw, PROMPT, llm, tiers);
    preds.push({ id: g.id, command: r.command, tier: r.tier });
  }
  const s = score(golden, preds);
  const pct = (a: number) => `${((100 * a) / s.cases).toFixed(0)}%`;
  const regole = preds.filter(p => p.tier === "regole").length;
  out.textContent = [
    `${s.cases} casi — validi ${pct(s.valid)}, esatti ${pct(s.exact)}, escalation ${pct(s.escalated)}, senza LLM ${pct(regole)}`,
    `action ${pct(s.fields.action)}  target ${pct(s.fields.target)}  direction ${pct(s.fields.direction)}  on ${pct(s.fields.on)}`,
    ...s.mismatches.map(m => `✗ ${m.id} [${m.fields.join(",")}] ${m.raw}`),
    "I casi non sono ancora stati rivisti a mano: leggi le differenze prima di fidarti del totale.",
  ].join("\n");
  btn.disabled = false;
}
$("diag").addEventListener("click", async ev => {
  const btn = ev.currentTarget as HTMLButtonElement, out = $("diagout");
  btn.disabled = true; out.textContent = "Chiamata in corso…";
  try {
    if (!window.claude) { out.textContent = "Questa pagina non gira dentro claude.ai."; return; }
    const ns = sampleNs ?? (await window.claude.use("sample") as SampleFn | null);
    if (!ns) { out.textContent = "La capability sample non è disponibile in questa vista (non concessa, non servita o non caricata)."; return; }
    sampleNs = ns; claudeParser = claudeAiLlm(ns); syncUi();
    const r = await ns.json('Rispondi con esattamente {"ok":true} e nient\'altro.', { modelTier: "quick" });
    out.textContent = `Risposta ricevuta: ${JSON.stringify(r)}`;
  } catch (e) {
    const err = e as { code?: string; message?: string };
    out.textContent = `Errore: ${err.code ?? "sconosciuto"} — ${err.message ?? String(e)}`;
  } finally { btn.disabled = false; }
});

async function spegniModello() { localParser = null; await engineLocale?.unload?.(); engineLocale = null; modelloAttivo = ""; }
conConferma($<HTMLButtonElement>("delall"), "Confermi? Vale per tutte le app di questo sito", () => true, async () => {
  await spegniModello(); await eliminaTuttaLaCache();
  whyLocal.textContent = "Tutti i modelli eliminati da questo browser. La partita è intatta."; syncUi(); void elencaModelli();
});
conConferma($<HTMLButtonElement>("delmodel"), "Confermi? Andrà riscaricato", () => true, async () => {
  const id = modelId.value.trim();
  if (id === modelloAttivo) await spegniModello();
  await eliminaDallaCache(id);
  whyLocal.textContent = "Modello eliminato da questo browser."; syncUi(); void elencaModelli();
});

// ---- Prova di velocità: l'ultimo risultato di ogni motore resta in tabella per il confronto ----
const VEL = "pietranera.velocita";
interface RigaVel { nome: string; ms: number; giuste: number; provate: number; lettura?: number; scrittura?: number; }
let velocita: RigaVel[] = [];
try { const v: unknown = JSON.parse(localStorage.getItem(VEL) ?? "[]"); if (Array.isArray(v)) velocita = v as RigaVel[]; } catch { /* ignora */ }
const tempo = (ms: number) => ms < 10 ? "<0,01 s" : `${(ms / 1000).toFixed(ms < 1000 ? 2 : 1).replace(".", ",")} s`;
function mostraVelocita() {
  $("veltab").hidden = !velocita.length;
  $("velrighe").replaceChildren(...[...velocita].sort((a, b) => a.ms - b.ms).map(r => {
    const tr = document.createElement("tr");
    tr.append(el("td", "", r.nome), el("td", "", tempo(r.ms)), el("td", "", `${r.giuste}/${r.provate}`),
      el("td", "", r.scrittura ? `${Math.round(r.lettura ?? 0)} / ${Math.round(r.scrittura)}` : "–"));
    return tr;
  }));
}
async function misuraVelocita(btn: HTMLButtonElement) {
  const out = $("velout");
  const stop = new AbortController(), fermati = $("stopvel");
  let ferma = () => {};
  fermati.hidden = false; fermati.onclick = () => { stop.abort(); fermaModello(); };
  btn.disabled = true; busy = true;
  try {
    if (pref.backend === "claude" && !claudeParser) await claudePronto;
    const { llm, tiers } = active(), tier = tiers[0]!;
    const nome = tier === "local" ? WEBLLM_MODELS.find(m => m.id === modelloAttivo)?.label.split(",")[0] ?? modelloAttivo
      : tier === "regole" ? "Regole" : tier === "quick" ? "Claude leggero" : "Claude standard";
    usi.length = 0;
    // Claude tiene in memoria le risposte identiche: la riga di prova rende ogni misura una chiamata vera.
    const prompt = tier === "quick" || tier === "default" ? `${PROMPT}\n<!-- prova ${Date.now()} -->` : PROMPT;
    let passo = "", trascorsi = 0;
    const mostra = () => { out.textContent = `${passo}${trascorsi ? ` ${trascorsi} s` : ""}`; };
    ferma = orologio(s => { trascorsi = s; mostra(); });
    const e = await provaVelocita(conLimite(llm, LIMITE_PROVA, () => {}, stop.signal), tier, prompt,
      (n, tot) => { passo = `${nome}: frase ${n + 1} di ${tot}…`; mostra(); });
    if (stop.signal.aborted) throw new Error("interrotta");
    if (!Number.isFinite(e.mediana)) throw new Error("nessuna risposta");
    const media = (f: (u: UsoLocale) => number | undefined) => { const v = usi.slice(1).map(f).filter((x): x is number => !!x); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined; };
    const riga: RigaVel = { nome, ms: e.mediana, giuste: e.giuste, provate: e.provate };
    const lettura = media(u => u.extra?.prefill_tokens_per_s), scrittura = media(u => u.extra?.decode_tokens_per_s);
    if (lettura && scrittura) { riga.lettura = lettura; riga.scrittura = scrittura; }
    velocita = [...velocita.filter(r => r.nome !== nome), riga];
    try { localStorage.setItem(VEL, JSON.stringify(velocita)); } catch { /* ignora */ }
    out.textContent = `${nome}: ${tempo(e.mediana)} per frase, ${giudizio(e.mediana)}.${e.errori ? ` Errori: ${e.errori}.` : ""}`
      + (pref.backend === "webllm" && tier !== "local" ? " Il modello locale non è attivo: ho misurato le regole." : "");
    mostraVelocita();
  } catch (e) {
    const err = e as { message?: string };
    out.textContent = stop.signal.aborted ? "Prova interrotta." : `Prova non riuscita: ${err.message ?? "errore"}.`;
  } finally { ferma(); fermati.hidden = true; btn.disabled = false; busy = false; }
}
conConferma($<HTMLButtonElement>("runvel"), "Confermi? 6 richieste a Claude", () => pref.backend === "claude",
  () => void misuraVelocita($<HTMLButtonElement>("runvel")));
mostraVelocita();

conConferma($<HTMLButtonElement>("runeval"), "Confermi? Consuma il tuo utilizzo",
  () => pref.backend === "claude",
  () => void eseguiValutazione($<HTMLButtonElement>("runeval")));

if (!webgpuAvailable()) whyLocal.textContent = "Questo browser non espone WebGPU: il modello locale non può girare.";
else if (window.claude) whyLocal.textContent = "Su claude.ai il download dei pesi è bloccato: usa la versione su GitHub Pages.";
if (!window.claude) whyClaude.textContent = "Disponibile solo dentro claude.ai.";
syncUi();

// Avvio
let testoSalvato: string | null = null;
try { testoSalvato = localStorage.getItem(KEY); } catch { $("autosave").textContent = "Questo browser non permette il salvataggio automatico: usa Scarica salvataggio."; }
const ripresa = leggi<Meta | null>(testoSalvato);
save = "save" in ripresa ? ripresa.save : fresh();
save.meta ??= save.log.map(() => null);
if (save.salvata) $("autosave").textContent = `Salvata in automatico: ${quando(save.salvata)}.`;
render();
const rilascio = new Date(`${RELEASE_DATE}T12:00:00`).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
$("versione").textContent = `Versione ${ENGINE_VERSION}, ${rilascio}`;
$("ver").textContent = `Codice ${ENGINE_VERSION}, storia ${STORY_VERSION}, ${rilascio}`;

// ---- Changelog nel Menu: gli stessi file del repo, resi come testo (mai come HTML) ----
function rendiChangelog(md: string, titolo: string): Node[] {
  const nodi: Node[] = [el("h3", "", titolo)];
  let ul: HTMLElement | null = null, li: HTMLElement | null = null;
  for (const riga of md.slice(md.indexOf("\n## ")).split("\n")) {
    const t = riga.replace(/[`*]/g, "").trim();
    if (!t) continue;
    if (riga.startsWith("## ")) { nodi.push(el("h4", "", t.slice(3).replace(/[[\]]/g, ""))); ul = li = null; }
    else if (riga.startsWith("### ")) { nodi.push(el("h5", "", t.slice(4))); ul = li = null; }
    else if (riga.startsWith("- ")) { if (!ul) nodi.push(ul = el("ul", "", "")); ul.append(li = el("li", "", t.slice(2))); }
    else if (li) li.textContent += ` ${t}`;                      // riga di continuazione
  }
  return nodi;
}
$("changelog").addEventListener("toggle", () => {
  if ($("chlog").childElementCount) return;
  $("chlog").append(...rendiChangelog(CHANGELOG_CODICE, "Codice"));
  $("chstoria").append(...rendiChangelog(CHANGELOG_STORIA, "Storia"));
});

// ---- Schermata iniziale: banner, autore, scelta del motore ----
const motori = [...document.querySelectorAll<HTMLInputElement>('input[name="motore"]')];
const motore = (v: Pref["backend"]) => motori.find(m => m.value === v)!;
function disattiva(v: Pref["backend"], nota: string, perche: string) {
  motore(v).disabled = true; $(nota).textContent = perche;
  if (motore(v).checked) motore("regole").checked = true;
}
motore(pref.backend).checked = true;
if (!window.claude) disattiva("claude", "nota-claude", "Disponibile nella versione su claude.ai.");
if (window.claude) disattiva("webllm", "nota-webllm", "Disponibile nella versione su GitHub Pages.");
else if (!webgpuAvailable()) disattiva("webllm", "nota-webllm", "Questo browser non ha WebGPU, che serve al modello.");
$("link-claude").hidden = !!window.claude;
$("link-pages").hidden = !window.claude;
if (save.log.length > 1) {
  $("gioca").textContent = replay(save.log).ended ? "Rivedi il finale" : "Continua la partita";
  $("ripresa").hidden = false; $("ricomincia").hidden = false;
  $("ripresa").textContent = `Partita salvata: ${riassunto(save)}${save.salvata ? `, ${quando(save.salvata)}` : ""}.`
    + (ripresa.stato === "cambiata" ? " Un aggiornamento del gioco ha cambiato l'esito di alcune mosse: puoi riprendere da qui o ricominciare." : "");
} else if (ripresa.stato === "illeggibile") {
  $("ripresa").hidden = false; $("vecchia").hidden = false;
  $("ripresa").textContent = "La partita salvata non è più leggibile con questa versione. Puoi scaricarne una copia prima di iniziarne una nuova.";
  $("vecchia").addEventListener("click", () => void scarica("pietranera-partita-vecchia.json", testoSalvato ?? ""));
}
conConferma($<HTMLButtonElement>("ricomincia"), "Confermi? La partita salvata va persa", () => true, () => { save = fresh(); persist(); entra(); });
$("gioca").addEventListener("click", () => entra());
function entra() {
  pref.backend = motori.find(m => m.checked)!.value as Pref["backend"]; savePref();
  document.body.classList.remove("intro");
  render(); syncUi();
  if (!touchDevice) input.focus();
  if (pref.backend === "webllm" && !localParser) void caricaModello();
}

// Claude e download si attivano separatamente: l'attesa di uno non deve bloccare l'altro.
const claudePronto: Promise<void> = (async () => {
  if (!window.claude) return;
  const ns = await window.claude.use("sample").catch(() => null) as SampleFn | null;
  if (ns) { sampleNs = ns; claudeParser = claudeAiLlm(ns); }
  else {
    disattiva("claude", "nota-claude", "Non disponibile in questa vista: prova ad accedere a claude.ai.");
    if (pref.backend === "claude" && !document.body.classList.contains("intro"))
      status.textContent = "Claude non è disponibile in questa vista: interpretano le regole.";
  }
})();
(async () => {
  if (!window.claude) { $("dl").hidden = false; return; }        // pagina normale: download diretto dal browser
  const dl = await window.claude.use("downloads").catch(() => null);
  if (dl) { downloads = dl as Downloads; $("dl").hidden = false; }
})();
