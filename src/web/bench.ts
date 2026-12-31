// Banco di prova del parser locale: carica un modello WebLLM e lo misura sul golden set.
import PROMPT from "../../prompt/nlu-prompt.md";
import PROMPT_LOCALE from "../../prompt/nlu-local.md";
import GOLDEN from "../../evals/golden.jsonl";
import { parseWithCascade, type LlmCall } from "../nlu.js";
import { WEBLLM_MODELS, MODELLO_PREDEFINITO, webllmLlm } from "../parsers/webllm.js";
import { loadEngine, webgpuAvailable } from "./webllm-loader.js";
import { score, type GoldenCase, type Prediction } from "../evalcore.js";
import type { Command } from "../types.js";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const modelSel = $<HTMLSelectElement>("model"), modelId = $<HTMLInputElement>("modelid"),
  prog = $<HTMLProgressElement>("prog"), statoModello = $("statoModello"), statoRun = $("statoRun"),
  vincolo = $<HTMLInputElement>("vincolo"), compatto = $<HTMLInputElement>("compatto"), rapida = $<HTMLInputElement>("rapida"),
  esito = $("esito"), righe = $("righe"), tabella = $("tabella"), sintesi = $("sintesi");

const golden = GOLDEN.split("\n").filter(l => l.trim()).map(l => JSON.parse(l) as GoldenCase);
let llm: LlmCall | null = null;
let ultimo: { modello: string; vincolo: boolean; compatto: boolean; viaRapida: boolean; casi: Riga[] } | null = null;

interface Riga { id: string; raw: string; atteso: string; ottenuto: string; ms: number; tier: string | null; ok: boolean; }
const breve = (c: { action: string; target: string | null; direction: string | null; parameters?: { on?: string } }) =>
  [c.action, c.target ?? "", c.direction ?? "", c.parameters?.on ? `→${c.parameters.on}` : ""].filter(Boolean).join(" ");

const FINTO = "__finto";
/** Motore fittizio: verifica l'interfaccia e la via rapida senza scaricare un solo byte di pesi. */
const llmFinto: LlmCall = async (_t, _s, raw) =>
  ({ action: "INVALID", target: null, direction: null, parameters: {}, confidence: 0.9, raw });

modelSel.replaceChildren(
  ...WEBLLM_MODELS.map(m => new Option(`${m.label} (${m.size})`, m.id)),
  new Option("prova a vuoto dell'interfaccia (nessun download)", FINTO));
modelId.value = MODELLO_PREDEFINITO; modelSel.value = MODELLO_PREDEFINITO;
modelSel.addEventListener("change", () => { modelId.value = modelSel.value; });

function abilita(pronto: boolean) {
  $<HTMLButtonElement>("prova").disabled = !pronto;
  $<HTMLButtonElement>("esegui").disabled = !pronto;
}

$("carica").addEventListener("click", async ev => {
  const btn = ev.currentTarget as HTMLButtonElement;
  if (modelId.value.trim() === FINTO) {
    llm = llmFinto; abilita(true);
    statoModello.textContent = "Motore fittizio attivo: nessun modello caricato. Serve solo a verificare pagina, via rapida e tabella.";
    return;
  }
  if (!webgpuAvailable()) { statoModello.textContent = "Questo browser non espone WebGPU: serve un browser con WebGPU attivo, e questa pagina va aperta in locale."; return; }
  btn.disabled = true; prog.hidden = false; statoModello.textContent = "Avvio del download…";
  const inizio = performance.now();
  try {
    const engine = await loadEngine(modelId.value.trim(), p => { prog.value = p.progress; statoModello.textContent = p.text; });
    llm = webllmLlm(engine, { vincolo: vincolo.checked, modello: modelId.value.trim(), compatto: compatto.checked && PROMPT_LOCALE });
    statoModello.textContent = `Modello pronto in ${((performance.now() - inizio) / 1000).toFixed(1)} s. I pesi restano nella cache del browser.`;
    prog.hidden = true; abilita(true);
  } catch (e) {
    prog.hidden = true;
    statoModello.textContent = `Caricamento non riuscito: ${(e as Error).message}`;
  } finally { btn.disabled = false; }
});
for (const o of [vincolo, compatto]) o.addEventListener("change", () => { if (llm) statoModello.textContent = "Ricarica il modello per applicare il cambio."; });

async function interpreta(raw: string): Promise<{ command: Command; tier: string | null; ms: number }> {
  const t0 = performance.now();
  const r = await parseWithCascade(raw, PROMPT, llm!, ["local"], 0.5, rapida.checked);
  return { command: r.command, tier: r.tier, ms: Math.round(performance.now() - t0) };
}

$("prova").addEventListener("click", async ev => {
  const btn = ev.currentTarget as HTMLButtonElement, raw = $<HTMLInputElement>("frase").value.trim();
  if (!raw) return;
  btn.disabled = true; esito.hidden = false; esito.textContent = "…";
  try {
    const r = await interpreta(raw);
    esito.textContent = `${JSON.stringify(r.command, null, 2)}\n\n[${r.tier ?? "fallito"}, ${r.ms} ms]`;
  } catch (e) { esito.textContent = `Errore: ${(e as Error).message}`; }
  finally { btn.disabled = false; }
});

$("esegui").addEventListener("click", async ev => {
  const btn = ev.currentTarget as HTMLButtonElement;
  btn.disabled = true; righe.replaceChildren(); tabella.hidden = false; sintesi.textContent = "";
  const preds: Prediction[] = [], casi: Riga[] = [];
  for (const [i, g] of golden.entries()) {
    statoRun.textContent = `Caso ${i + 1} di ${golden.length}: ${g.raw}`;
    let riga: Riga;
    try {
      const r = await interpreta(g.raw);
      preds.push({ id: g.id, command: r.command, tier: r.tier });
      const atteso = breve(g.expected), ottenuto = breve(r.command);
      riga = { id: g.id, raw: g.raw, atteso, ottenuto, ms: r.ms, tier: r.tier, ok: atteso === ottenuto };
    } catch (e) {
      preds.push({ id: g.id, command: null });
      riga = { id: g.id, raw: g.raw, atteso: breve(g.expected), ottenuto: `errore: ${(e as Error).message}`, ms: 0, tier: null, ok: false };
    }
    casi.push(riga);
    const tr = document.createElement("tr");
    tr.className = riga.ok ? "ok" : "ko";
    for (const [testo, mono] of [[riga.id, false], [riga.raw, false], [riga.atteso, true], [riga.ottenuto, true], [riga.ms ? String(riga.ms) : "", false]] as const) {
      const td = document.createElement("td");
      if (mono) td.className = "mono";
      td.textContent = testo;
      tr.append(td);
    }
    righe.append(tr);
  }
  const s = score(golden, preds);
  const tempi = casi.filter(c => c.tier === "local" && c.ms).map(c => c.ms).sort((a, b) => a - b);
  const q = (p: number) => tempi.length ? `${tempi[Math.min(tempi.length - 1, Math.floor(p * tempi.length))]} ms` : "n/d";
  const pct = (a: number) => `${((100 * a) / s.cases).toFixed(0)}%`;
  sintesi.textContent = [
    `modello: ${modelId.value.trim()}   vincolo schema: ${vincolo.checked ? "sì" : "no"}   istruzioni brevi: ${compatto.checked ? "sì" : "no"}   via rapida: ${rapida.checked ? "sì" : "no"}`,
    `${s.cases} casi — JSON valido ${pct(s.valid)}, comando esatto ${pct(s.exact)}, risolti senza modello ${pct(casi.filter(c => c.tier === "regole").length)}`,
    `campi — action ${pct(s.fields.action)}  target ${pct(s.fields.target)}  direction ${pct(s.fields.direction)}  on ${pct(s.fields.on)}`,
    `latenza del modello — mediana ${q(0.5)}, 90° percentile ${q(0.9)} su ${tempi.length} chiamate`,
    `Le attese del golden set non sono state riviste a mano: leggi le righe rosse prima di fidarti del totale.`,
  ].join("\n");
  statoRun.textContent = "";
  ultimo = { modello: modelId.value.trim(), vincolo: vincolo.checked, compatto: compatto.checked, viaRapida: rapida.checked, casi };
  $<HTMLButtonElement>("esporta").disabled = false;
  btn.disabled = false;
});

$("esporta").addEventListener("click", () => {
  if (!ultimo) return;
  const blob = new Blob([JSON.stringify({ ...ultimo, data: new Date().toISOString() }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `pietranera-bench-${ultimo.modello}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

if (!webgpuAvailable())
  statoModello.textContent = "WebGPU non disponibile qui. Apri questa pagina in locale, con un browser che espone WebGPU.";
