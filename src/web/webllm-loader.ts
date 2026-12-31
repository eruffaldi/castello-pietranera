// Caricamento dinamico di WebLLM da CDN. Richiede WebGPU e il download dei pesi (non disponibile su claude.ai).
import type { MlcEngine } from "../parsers/webllm.js";

const CDN = "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js";
export interface LoadProgress { text: string; progress: number; }

export function webgpuAvailable(): boolean { return typeof navigator !== "undefined" && "gpu" in navigator; }

export async function loadEngine(model: string, onProgress: (p: LoadProgress) => void): Promise<MlcEngine> {
  const mod = (await import(/* @vite-ignore */ CDN)) as {
    CreateMLCEngine(model: string, opts: { initProgressCallback: (r: LoadProgress) => void }): Promise<MlcEngine>;
  };
  return mod.CreateMLCEngine(model, { initProgressCallback: p => onProgress({ text: p.text, progress: p.progress ?? 0 }) });
}

// ---- Cache dei modelli: Cache API del browser, separata per origine (per esempio eruffaldi.github.io) ----
const CACHE = ["webllm/model", "webllm/config", "webllm/wasm"];
const riguarda = (url: string, id: string) => url.includes(`/${id}/`) || url.includes(`/${id.replace(/-MLC$/, "")}_`) || url.includes(`/${id.replace(/-MLC$/, "")}-`);

/** Modelli i cui pesi sono, anche in parte, già in questo browser. Non carica la libreria. */
export async function modelliInCache(): Promise<Set<string>> {
  const trovati = new Set<string>();
  try {
    if (!(await caches.has(CACHE[0]!))) return trovati;
    for (const r of await (await caches.open(CACHE[0]!)).keys()) {
      const m = /\/mlc-ai\/([^/]+)\/.*params_shard/.exec(r.url);
      if (m) trovati.add(m[1]!);
    }
  } catch { /* cache non disponibile in questa vista */ }
  return trovati;
}

export async function eliminaDallaCache(id: string): Promise<void> {
  for (const nome of CACHE) {
    if (!(await caches.has(nome))) continue;
    const c = await caches.open(nome);
    for (const r of await c.keys()) if (riguarda(r.url, id)) await c.delete(r);
  }
}

/** Svuota la cache di tutti i modelli del sito, anche quelli scaricati da altre app sulla stessa origine. */
export async function eliminaTuttaLaCache(): Promise<void> {
  for (const nome of CACHE) await caches.delete(nome);
}

/** Spazio occupato da tutto il sito in questo browser, in byte (stima del browser). */
export async function spazioOccupato(): Promise<number | null> {
  try { return (await navigator.storage.estimate()).usage ?? null; } catch { return null; }
}

/** Messaggi della libreria, in inglese e per blocchi grandi, resi leggibili. */
export function avanzamento(p: LoadProgress): string {
  const mb = /(\d+)\s?MB/.exec(p.text)?.[1], pct = `${Math.round(p.progress * 100)}%`;
  if (/^Fetching/.test(p.text)) return `Scarico il modello: ${pct}${mb ? `, ${mb} MB` : ""}`;
  if (/^Loading model from cache/.test(p.text)) return `Carico il modello già scaricato: ${pct}`;
  if (/shader/i.test(p.text)) return "Preparo la scheda grafica";
  if (/^Finish/.test(p.text)) return "Modello caricato";
  return "Avvio il download: il primo blocco può richiedere un po'";
}
