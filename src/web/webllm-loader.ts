// Caricamento dinamico di WebLLM da CDN. Richiede WebGPU e il download dei pesi (non disponibile su claude.ai).
import type { MlcEngine } from "../parsers/webllm.js";

const CDN = "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.79/+esm";
export interface LoadProgress { text: string; progress: number; }

export function webgpuAvailable(): boolean { return typeof navigator !== "undefined" && "gpu" in navigator; }

export async function loadEngine(model: string, onProgress: (p: LoadProgress) => void): Promise<MlcEngine> {
  const mod = (await import(/* @vite-ignore */ CDN)) as {
    CreateMLCEngine(model: string, opts: { initProgressCallback: (r: LoadProgress) => void }): Promise<MlcEngine>;
  };
  return mod.CreateMLCEngine(model, { initProgressCallback: p => onProgress({ text: p.text, progress: p.progress ?? 0 }) });
}
