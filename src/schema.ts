// JSON Schema del contratto Command, derivato dalle stesse costanti usate dall'engine (niente deriva).
import { ACTIONS, DIRECTIONS } from "./types.js";

/** Forma usabile direttamente come input_schema di un tool (senza $schema/$id). */
export const COMMAND_TOOL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["action", "target", "direction", "parameters", "confidence", "raw"],
  properties: {
    action: { type: "string", enum: [...ACTIONS] },
    target: { type: ["string", "null"], description: "Sostantivo usato dal giocatore, forma base, senza articolo" },
    direction: { type: ["string", "null"], enum: [...DIRECTIONS, null] },
    parameters: {
      type: "object", additionalProperties: false,
      properties: { on: { type: "string", description: "Secondo oggetto di USE: ciò su cui si agisce" } },
    },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    raw: { type: "string", description: "Input originale del giocatore, invariato" },
  },
} as const;

/** Documento JSON Schema completo, pubblicato in schema/command.schema.json. */
export const COMMAND_JSON_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://pietranera.local/schema/command-1.json",
  title: "Command",
  ...COMMAND_TOOL_SCHEMA,
};
