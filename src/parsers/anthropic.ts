// Adattatore Anthropic Messages API con tool use forzato: l'output è vincolato allo schema Command.
import { COMMAND_TOOL_SCHEMA } from "../schema.js";
import type { LlmCall, Tier } from "../nlu.js";

export const DEFAULT_MODELS: Partial<Record<Tier, string>> = {
  quick: "claude-haiku-4-5-20251001",
  default: "claude-sonnet-5",
};

export function anthropicLlm(apiKey: string, models: Partial<Record<Tier, string>> = DEFAULT_MODELS): LlmCall {
  return async (tier, system, raw) => {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: models[tier] ?? models.default,
        max_tokens: 300,
        temperature: 0,
        // cache_control è efficace solo sopra la soglia minima di token del modello; sotto viene ignorato.
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        tools: [{ name: "emit_command", description: "Emette il comando di gioco strutturato.", input_schema: COMMAND_TOOL_SCHEMA }],
        tool_choice: { type: "tool", name: "emit_command" },
        messages: [{ role: "user", content: raw }],
      }),
    });
    if (!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`);
    const data = (await res.json()) as { content: Array<{ type: string; input?: unknown }> };
    return data.content.find(b => b.type === "tool_use")?.input ?? null;
  };
}
