// Interprete a regole: riconosce i verbi del gioco senza alcun modello. Funziona ovunque, anche offline.
// Conosce la lingua, non il mondo: non sa quali stanze o oggetti esistano, come il parser LLM.
import { fastParse } from "../fastparse.js";
import type { Command, Direction } from "../types.js";
import type { LlmCall } from "../nlu.js";

const pulisci = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[’`]/g, "'").replace(/[.,;:!?«»"]/g, " ").replace(/\s+/g, " ").trim();

const ARTICOLO = /^(?:(?:il|lo|la|i|gli|le|un|uno|una|quel|quella|quello|questo|questa)\s+|(?:l|un|quell|quest)'\s*)/;
const AVVERBIO = /\b(?:vecchi[oa]|antic[oa]|ner[oa]|pesante|spent[oa]|freddo|fredda|attentamente|bene|meglio|ancora|adesso|ora|subito|con attenzione|con cura|da vicino)\b/g;
const PREP = /^(?:(?:in cima|intorno|vicino|davanti|dietro|sotto|sopra|dentro|fuori|verso|attraverso)\s+)?(?:(?:a|al|allo|alla|ai|agli|alle|da|dal|dalla|dallo|dalle|in|nel|nello|nella|nei|negli|nelle|su|sul|sullo|sulla|sui|sugli|sulle|con|col|per|tra|fra|contro)\s+|(?:all|dall|nell|sull)'\s*)?/;

/** Dal complemento al solo sostantivo: niente preposizioni, articoli, avverbi o specificazioni («del conte»). */
function nome(s: string): string | null {
  let t = s.replace(AVVERBIO, " ").replace(/\s+/g, " ").trim()
    .replace(PREP, "").replace(ARTICOLO, "");
  if (/^(?:libro|trattato|volume|genealogia|educazione|buona educazione)\s/.test(t)) return t;      // «libro dei corvi»: qui la specificazione è il titolo
  t = t.replace(/^retro (?:del|dello|della|dell')\s*/, "")
    .replace(/\s+(?:del|dello|della|dei|degli|delle)\s.*$|\s+dell'.*$/, "").trim();
  return t || null;
}

const verbi = (elenco: string) => new RegExp(`^(?:${elenco})(?:\\s+(.*))?$`);
const PRENDI = verbi("prend[io]|prendere|raccogli|raccolgo|raccogliere|afferr[ao]|pigli[ao]|recuper[ao]|tir[ao]|sfil[ao]|estra[ei]|estraggo");
const LEGGI = verbi("legg[io]|leggere|sfogli[ao]|sfogliare");
const PARLA = verbi("parl[ao]|parlare|chied[io]|chiedere|salut[ao]|interrog[ao]|domand[ao]|rispond[io]");
const ESAMINA = verbi("esamin[ao]|esaminare|guard[ao]|guardare|osserv[ao]|frug[ao]|frugare|cerc[ao]|cercare|controll[ao]|ispezion[ao]|studi[ao]|perquisisc[io]|annus[ao]|odor[ao]|tocc[ao]");
const VAI = verbi("va|va'|vai|vado|andare|entr[ao]|torn[ao]|raggiung[io]|prosegu[io]|mi dirigo|mi avvicino|mi sporgo|mi affaccio|attravers[ao]");
const SALI = verbi("sal[io]|salgo|salire"), SCENDI = verbi("scend[io]|scendere");
const APRI = verbi("apr[io]|aprire|sblocc[ao]");
const FORZA = verbi("forz[ao]|sollev[ao]|smuov[io]|spost[ao]|scoperchi[ao]");
const TUFFATI = /^(?:mi tuffo|tuffati|tuffarsi|tuffarmi|tuffo|fai un tuffo|faccio un tuffo|nuot[ao]|mi immergo|fai il bagno|faccio il bagno)(?:\s+(.*))?$/;
const BUTTATI = /^(?:mi butto|buttati|mi getto|gettati|mi lancio|lanciati|salt[ao])\s+(.*)$/;
const MANGIA = /^(?:mangi[ao]|mangiare|bev[io]|bere|assaggi[ao]|assaggiare|addent[ao]|morde?|mordo|mordi|lecc[ao]|gust[ao]|sorseggi[ao]|ingoi[ao]|divor[ao])(?:\s+(.*))?$/;
const BRINDA = /^brind[ao](?:\s.*)?$/;
const FAILEVA = verbi("faccio leva|fai leva|fare leva");
const SCALDA = verbi("scald[ao]|riscald[ao]|bruci[ao]");
const RIEMPI = verbi("riemp[io]|ricaric[ao]");
const ROMPI = verbi("spezz[ao]|romp[io]|distrugg[io]|spacc[ao]|gett[ao]|butt[ao]|lanci[ao]|batt[io]|immerg[io]");
const USA = verbi("us[ao]|usare|utilizz[ao]|accend[io]|accendere|spegn[io]|spengo|mett[io]|mettere|pos[ao]|posare|appoggi[ao]|inserisc[io]|infil[ao]|infilo|vers[ao]|pulisc[io]|avvicin[ao]");

const LUOGO = /\s+(?=(?:su|sul|sullo|sulla|sui|sulle|in|nel|nello|nella|nelle|dentro|contro|tra|fra|per|a|al|alla)\s|(?:sull|nell|all)')/;
const STRUMENTO = /\s+(?:con|col|usando)\s+/;

/** Meta di una salita o discesa; «con la lanterna» o «le scale» non sono luoghi. */
const meta = (resto = ""): string | null => (/^(?:con|le|la|lo|per)\s/.test(resto) ? null : nome(resto));

function usa(resto: string): { target: string | null; on: string | null } {
  const [cosa, strumento] = resto.split(STRUMENTO);
  if (strumento) return { target: nome(strumento), on: nome(cosa!) };      // «apri la porta con la chiave»
  const i = resto.search(LUOGO);
  if (i > 0) return { target: nome(resto.slice(0, i)), on: nome(resto.slice(i).trim()) };
  return { target: nome(resto), on: null };
}

export function parseRegole(raw: string): Command {
  const cmd = (action: Command["action"], o: { target?: string | null; direction?: Direction | null; on?: string | null; confidence?: number } = {}): Command =>
    ({ action, target: o.target ?? null, direction: o.direction ?? null, parameters: o.on ? { on: o.on } : {}, confidence: o.confidence ?? 0.9, raw });
  const invalido = cmd("INVALID", { confidence: 1 });

  // Più azioni in una frase: si esegue solo la prima, come da master prompt.
  const t = pulisci(raw.split(/\s+(?:e\s+poi|poi|quindi)\s+|\s+e\s+(?=\p{L}+(?:o|i|a)\s)|[;,]\s*/iu)[0] ?? "")
    .replace(/^(?:voglio|vorrei|provo a|prova a|cerco di|devo|posso)\s+/, "");
  if (/^(?:che )?cosa (?:ho|porto|c'e)\b.*(?:zaino|borsa|tasca|con me)$/.test(t)) return cmd("INVENTORY");
  const rapido = fastParse(t);
  if (rapido) return { ...rapido, raw };

  let m: RegExpExecArray | null;
  // Tuffarsi è un movimento verso il basso; «mi butto» lo è solo se si dice in quale acqua.
  if ((m = TUFFATI.exec(t))) return cmd("MOVE", { target: nome((m[1] ?? "").replace(/^giu\b\s*/, "")) ?? "acqua", direction: "DOWN" });
  if ((m = BUTTATI.exec(t)) && /^(?:acqua|fossato|fossa|pozzo)/.test(nome(m[1]!) ?? "")) return cmd("MOVE", { target: nome(m[1]!), direction: "DOWN" });
  // Mangiare e bere sono USE della portata; senza dire cosa, l'engine chiede.
  if ((m = MANGIA.exec(t))) {
    const cosa = (m[1] ?? "").replace(/^(?:un|una|qualche)\s*(?:po'?|sorso|pezzo|boccone|morso|fetta|cucchiaio|dito|goccio)\s+(?:di\s+|d')/, "")
      .replace(/^(?:del|dello|della|dei|delle)\s+|^dell'/, "").replace(/\s+(?:da|dal|dalla|con|in|nel|nella|sul|sulla)\s.*$/, "");
    return cmd("USE", { target: nome(cosa) ?? "cibo" });
  }
  if (BRINDA.test(t)) return cmd("USE", { target: "vino" });
  if ((m = FAILEVA.exec(t))) return cmd("USE", { target: "leva", on: nome(m[1] ?? "") });
  if ((m = PRENDI.exec(t))) return cmd("TAKE", { target: nome(m[1] ?? "") });
  if ((m = PARLA.exec(t))) return cmd("TALK", { target: nome((m[1] ?? "").replace(/\s+(?:di|su|dove|come|cosa|chi|perche)\s.*$/, "")) });
  if ((m = SALI.exec(t))) return cmd("MOVE", { direction: "UP", target: meta(m[1]) });
  if ((m = SCENDI.exec(t))) return cmd("MOVE", { direction: "DOWN", target: meta(m[1]) });
  if ((m = VAI.exec(t))) {
    const resto = m[1] ?? "", dir = fastParse(resto);
    return dir?.action === "MOVE" ? { ...dir, raw } : cmd("MOVE", { target: nome(resto) });
  }
  if ((m = LEGGI.exec(t))) return cmd("USE", { target: nome(m[1] ?? "") ?? "libro", on: "pagine" });
  if ((m = ESAMINA.exec(t))) return cmd("EXAMINE", { target: nome(m[1] ?? "") });

  const esegui = (r: RegExp) => { const x = r.exec(t); return x ? usa(x[1] ?? "") : null; };
  let u: ReturnType<typeof usa> | null;
  // Verbi con strumento implicito: la lingua lo sottintende, l'engine verifica che tu lo abbia.
  if ((u = esegui(APRI))) return u.on ? cmd("USE", u)
    : /^(?:porta|portone|serratura)/.test(u.target ?? "") ? cmd("USE", { target: "chiave", on: u.target })
    : /^(?:sarcofago|tomba|coperchio|cassa)/.test(u.target ?? "") ? cmd("USE", { target: "leva", on: u.target })
    : /^(?:libro|trattato|volume)/.test(u.target ?? "") ? cmd("USE", { target: u.target })
    : cmd("EXAMINE", { target: u.target });
  if ((u = esegui(FORZA))) return cmd("USE", u.on ? u : { target: "leva", on: u.target });
  if ((u = esegui(SCALDA))) return cmd("USE", u.on ? (/^(?:lanterna|fiamma|fuoco|lume)$/.test(u.target ?? "") ? { target: u.on, on: u.target } : u) : { target: u.target, on: "fiamma" });
  if ((u = esegui(RIEMPI))) return cmd("USE", u.on ? u : { target: "olio", on: u.target });
  // Gesti distruttivi senza un «dove»: meglio chiedere che concludere la partita per un malinteso.
  if ((u = esegui(ROMPI))) return cmd("USE", { ...u, confidence: u.on ? 0.9 : 0.3 });
  if ((u = esegui(USA))) return cmd("USE", u);
  return invalido;
}

/** Stessa forma degli altri interpreti, così passa dalla stessa cascata e dalla stessa valutazione. */
export const regoleLlm: LlmCall = async (_tier, _system, raw) => parseRegole(raw);
