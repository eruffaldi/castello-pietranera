// Contratto tra NLU Layer (LLM) ed Engine Layer (FSM).
export const ACTIONS = ["LOOK", "MOVE", "TAKE", "USE", "EXAMINE", "TALK", "INVENTORY", "INVALID"] as const;
export const DIRECTIONS = ["NORTH", "SOUTH", "EAST", "WEST", "UP", "DOWN"] as const;

export type Action = (typeof ACTIONS)[number];
export type Direction = (typeof DIRECTIONS)[number];

export interface Command {
  action: Action;
  target: string | null;
  direction: Direction | null;
  parameters: { on?: string; [k: string]: unknown };
  confidence: number;
  raw?: string;
}

export type ItemLocation = string; // id stanza | "inventory" | "hidden" | "consumed"

export type Ending = "sigillo" | "spezzato" | "liberato" | "imprigionato" | "fuga" | "abbandono" | "tuffo" | "banchetto";

export interface GameState {
  schema: 2;
  room: string;
  items: Record<string, ItemLocation>;
  flags: Record<string, boolean>;
  talk: Record<string, number>;
  visited: string[];
  turn: number;
  oil: number;
  ended: null | Ending;
}

export interface StepResult {
  state: GameState;
  text: string;
  consumedTurn: boolean;
}
