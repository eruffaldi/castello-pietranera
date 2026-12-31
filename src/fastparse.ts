// Via rapida: comandi elementari riconosciuti da regole, senza chiamare l'LLM.
// Riconosce solo frasi che combaciano per intero, così ogni ambiguità resta all'interprete semantico.
import type { Command, Direction } from "./types.js";

const DIRS: Record<string, Direction> = {
  nord: "NORTH", n: "NORTH", settentrione: "NORTH",
  sud: "SOUTH", s: "SOUTH", meridione: "SOUTH",
  est: "EAST", e: "EAST", oriente: "EAST",
  ovest: "WEST", o: "WEST", w: "WEST", occidente: "WEST",
  su: "UP", sali: "UP", salgo: "UP", salire: "UP", sopra: "UP", "in alto": "UP", "di sopra": "UP",
  giu: "DOWN", scendi: "DOWN", scendo: "DOWN", scendere: "DOWN", sotto: "DOWN", "in basso": "DOWN", "di sotto": "DOWN",
};
const VERBI = "vai|va|vado|andare|andiamo|muoviti|mi sposto|spostati|procedi|prosegui|dirigiti|cammina|torna|torno|continua|prendi la strada";
const PREP = "a|ad|al|allo|alla|verso|per|in|su|di";

export const normalize = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[.,;:!?«»"']/g, " ").replace(/\s+/g, " ").trim();

const MOVE = new RegExp(`^(?:(?:${VERBI})\\s+)?(?:(?:${PREP})\\s+)?(${Object.keys(DIRS).join("|")})$`);
const LOOK = /^(?:guarda|guardo|guardati|osserva|osservo|descrivi|dove sono|dove mi trovo|guarda(?:ti)? (?:intorno|attorno)|guardo (?:intorno|attorno)|che c e qui|riguarda)$/;
const INV = /^(?:inventario|inv|cosa ho|che cosa ho|cosa porto|cosa ho con me|cosa sto portando|cosa ho addosso|zaino|borsa)$/;

/** Comando elementare, oppure null se la frase va interpretata dall'LLM. */
export function fastParse(raw: string): Command | null {
  const t = normalize(raw);
  if (!t) return null;
  const base = { target: null, direction: null, parameters: {}, confidence: 1, raw } as const;
  const m = MOVE.exec(t);
  if (m) return { ...base, action: "MOVE", direction: DIRS[m[1]!]! };
  if (LOOK.test(t)) return { ...base, action: "LOOK" };
  if (INV.test(t)) return { ...base, action: "INVENTORY" };
  return null;
}

/** Comando prodotto da un collegamento dell'interfaccia: nessuna interpretazione, nessun costo. */
export function linkCommand(direction: Direction, etichetta: string): Command {
  return { action: "MOVE", target: null, direction, parameters: {}, confidence: 1, raw: `(${etichetta})` };
}
