// Engine Layer: FSM deterministica. Nessuna I/O, nessuna casualità.
import { ACTIONS, DIRECTIONS, type Command, type Direction, type Ending, type GameState, type StepResult } from "./types.js";
import { ITEMS, NPCS, ROOMS, START_ROOM, LOW_CONFIDENCE, CLUES, EXIT_ROOM, ACQUA, TAVOLA, OIL_START, OIL_REFILL, SPRUZZO } from "./world.js";

export const ENGINE_VERSION = "0.18.0";
/** Data di rilascio di questa versione, mostrata nel gioco. */
export const RELEASE_DATE = "2026-12-31";

const DIR_IT: Record<string, string> = { NORTH: "nord", SOUTH: "sud", EAST: "est", WEST: "ovest", UP: "su", DOWN: "giù" };

export function initialState(): GameState {
  const items: Record<string, string> = {};
  for (const [id, it] of Object.entries(ITEMS)) items[id] = it.start;
  return { schema: 2, room: START_ROOM, items, flags: {}, talk: {}, visited: [START_ROOM], turn: 0, oil: OIL_START, ended: null };
}

export const norm = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .trim().replace(/^(?:(?:il|lo|la|i|gli|le|un|uno|una)\s+|(?:l|un)'\s*)/, "").trim();
const matches = (target: string, names: string[]) => names.some(n => norm(n) === norm(target));

/** Validazione strutturale del JSON prodotto dal NLU. Ritorna un messaggio d'errore o null. */
export function validate(c: unknown): string | null {
  if (typeof c !== "object" || c === null) return "comando non è un oggetto";
  const o = c as Record<string, unknown>;
  if (!ACTIONS.includes(o.action as never)) return `action non valida: ${String(o.action)}`;
  if (o.target !== null && typeof o.target !== "string") return "target deve essere stringa o null";
  if (o.direction !== null && !DIRECTIONS.includes(o.direction as never)) return `direction non valida: ${String(o.direction)}`;
  if (typeof o.parameters !== "object" || o.parameters === null) return "parameters deve essere un oggetto";
  if (typeof o.confidence !== "number" || o.confidence < 0 || o.confidence > 1) return "confidence deve essere un numero in [0,1]";
  return null;
}

/** Quanti indizi sul vero colpevole il giocatore ha osservato. */
export function insight(s: GameState): number {
  return CLUES.filter(c => s.flags[`clue_${c}`]).length;
}

const EPILOGHI: Record<Ending, (sa: boolean) => string> = {
  sigillo: sa => sa
    ? "Posi il sigillo nell'incavo, sapendo cosa stai facendo.\nLe mani scolpite si stringono sulla pietra e i polsi del conte si serrano per sempre. Alle tue spalle la livrea sbiadita si fa pulita, nuova, solida.\n«Grazie, straniero» dice Vilmaro, e ti supera sulle scale.\nEsci dal castello. Qualcosa esce con te, e cammina più svelto.\n\nFINE — il patto cambia intestatario."
    : "Posi il sigillo nell'incavo tra le mani del conte. La pietra nera si incrina con un suono lungo, quasi un sospiro.\nTi sembra di aver fatto la cosa giusta.\nSulla strada del ritorno un vecchio in livrea ti supera senza salutare. Non lascia impronte nella polvere, e va verso il paese.\n\nFINE — hai liberato qualcuno. Non chi credevi.",
  spezzato: sa => sa
    ? "Il sigillo sparisce nel nero senza un cerchio d'onda.\nNella cripta, sotto di te, la pietra si apre come un baccello secco: i polsi scolpiti si sciolgono. In alto, la livrea sbiadita si affloscia su se stessa e non resta nemmeno la polvere.\nAl primo vento vero da secoli, le fronde intorno al castello si muovono.\n\nFINE — il patto è rotto, non ceduto."
    : "Ti liberi del sigillo quasi per istinto, senza saper dire perché.\nIl castello geme in ogni trave. Dalla cripta sale un suono di pietra che si apre, e dalla sala uno di stoffa che cade a terra vuota.\nNon capirai mai del tutto cosa hai sciolto, ma il vento torna a muovere le fronde.\n\nFINE — il patto è rotto, per caso.",
  liberato: () => "Infili la leva sotto il coperchio e spingi con tutto il peso. La pietra cede di un dito, poi scivola.\nQualcosa tira: la cassa vuole richiudersi su di te. Ma il sigillo che porti addosso è la chiave della casata, e finché sta fuori la pietra non può serrarsi su nessuno.\nDentro non c'è un corpo: c'è un uomo che apre gli occhi e respira come chi riemerge. In alto, un grido di stoffa e poi niente.\n\nRisalite insieme. Il conte non parla per tutto il tragitto, e sul ponte ti dice soltanto il tuo nome, che non gli avevi detto.\n\nFINE — hai aperto la pietra e sei rimasto fuori.",
  imprigionato: () => "Infili la leva sotto il coperchio e spingi. La pietra cede di un dito.\nDal bordo esce un freddo che non è aria. La leva ti si incolla alla mano, il coperchio scivola via e la cassa è vuota: il conte non è più lì da tempo, o forse non lo è mai stato.\nLa pietra vuole sempre qualcuno dentro. Il ferro apre, ma non trattiene.\nL'ultima cosa che senti, mentre la pietra si richiude, è un passo leggero sulle scale che sale verso la luce.\n\nFINE — il posto era libero, e lo hai preso tu.",
  tuffo: () => "Ti tuffi con uno stile che meriterebbe un pubblico.\nNessuno schizzo. Nessun cerchio. L'acqua nera ti accoglie con un educato «oh».\n\nLa mattina dopo, sul ponte, ci sono i tuoi stivali: asciutti, lucidati, con dentro un biglietto.\n«Ospite gradito. Tuffo: sette e mezzo. Si prega di non mandarne altri prima di cena.»\nLa grafia non è del conte. Non è nemmeno di Vilmaro. Al castello, sull'argomento, si cambia discorso.\n\nFINE — sei morto, ma nessuno sa dire esattamente di cosa.",
  banchetto: () => "Ti siedi un momento, giusto il tempo di riprenderti. A tavola c'era ancora un posto libero. Adesso non più.\nQualcuno in livrea ti riempie la coppa fino all'orlo, con il gesto di chi l'ha fatto molte volte.\n«Finalmente un ospite che si ferma a cena.»\n\nFINE — il banchetto di San Martino ha un commensale in più.",
  fuga: () => "Attraversi il ponte con il sigillo in tasca.\nAlle tue spalle non succede niente: nessun crollo, nessun grido. Il castello aspetta, come ha sempre fatto.\nIl sigillo però pesa ogni giorno un po' di più, e di notte è freddo anche d'estate.\n\nFINE — te ne sei andato con il problema addosso.",
  abbandono: () => "Attraversi il ponte a mani vuote e non ti volti.\nPietranera resta dietro di te, intatta: un banchetto mai finito, un uomo legato sotto la pietra, un altro che aspetta il suo cambio.\nQualcun altro, un giorno, salirà quelle scale.\n\nFINE — hai lasciato tutto com'era.",
};

function finale(s: GameState, ending: Ending): string {
  s.ended = ending;
  return EPILOGHI[ending](insight(s) >= 3);
}

const alBuio = (s: GameState): boolean => !!ROOMS[s.room]?.buio && !s.flags.lanterna_accesa;

/** Direzioni praticabili o bloccate, ma note al giocatore: i passaggi segreti compaiono solo dopo la scoperta. */
export function usciteVisibili(s: GameState): Direction[] {
  if (alBuio(s)) return ["UP"];                                  // a tentoni si ritrova solo la scala
  return (Object.entries(ROOMS[s.room]?.exits ?? {}) as [Direction, { hiddenBy?: string }][])
    .filter(([, e]) => !e.hiddenBy || s.flags[e.hiddenBy]).map(([d]) => d);
}

const LIBRO_GENERICO = /^(?:libr[oi]|trattat[oi]|volum[ei]|titoli|scaffal[ei]|dorsi)$/;
const titoli = (s: GameState) => Object.entries(ITEMS).filter(([id, i]) => i.libro && s.items[id] === "libreria").map(([, i]) => i.name).join(", ");

/** Trova un libro a portata di mano dal titolo, da un suo pezzo o da «libro dei corvi». Se è generico vale l'unico che si ha in mano. */
function trovaLibro(s: GameState, target: string): string | null {
  const t = norm(target).replace(/[«»"]/g, ""), qui = Object.entries(ITEMS).filter(([id, i]) => i.libro && [s.room, "inventory"].includes(s.items[id]!));
  if (/^(?:libro|trattato|volume)$/.test(t)) {
    const inMano = qui.filter(([id]) => s.items[id] === "inventory");
    return inMano.length === 1 ? inMano[0]![0] : null;
  }
  const parole = /^(?:libro|trattato|volume)\s/.test(t) ? t.split(/[\s']+/) : [];
  return qui.find(([, i]) => matches(t, i.names) || (t.length >= 8 && norm(i.libro!.titolo).startsWith(t))
    || (parole.length > 0 && i.libro!.chiavi.some(k => parole.includes(k))))?.[0] ?? null;
}

function apriPassaggio(s: GameState): string {
  const titolo = ITEMS.libro_porte!.name;
  if (s.flags.passaggio) return `${titolo} è fissato a un perno. Lo scaffale è già aperto: la scala scende verso la cripta.`;
  s.flags.passaggio = true;
  return `Tiri a te ${titolo}. Resiste, fa clic, e lo scaffale ruota su se stesso con un sospiro. Dietro, una scala stretta scende nel buio.\nÈ il modo numero cinquantuno.`;
}

function sfoglia(s: GameState, id: string): string {
  if (id === "libro_porte") return apriPassaggio(s);
  const i = ITEMS[id]!;
  if (i.clue) s.flags[`clue_${i.clue}`] = true;
  return `Sfogli ${i.name}. ${i.libro!.pagina}`;
}

function describeRoom(s: GameState): string {
  const r = ROOMS[s.room]!;
  const parts = [`${r.name}\n${r.text}`];
  const here = Object.entries(s.items).filter(([id, loc]) => loc === s.room && !(ITEMS[id]!.libro && s.room === "libreria")).map(([id]) => ITEMS[id]!.name);
  if (here.length) parts.push(`Qui vedi: ${here.join(", ")}.`);
  if (r.npc) parts.push(`${cap(NPCS[r.npc]!.name)} è qui.`);
  parts.push(`Uscite: ${usciteVisibili(s).map(d => DIR_IT[d]).join(", ")}.`);
  return parts.join("\n");
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function findItem(s: GameState, target: string, where: "room" | "inv" | "any"): string | null {
  for (const [id, it] of Object.entries(ITEMS)) {
    if (!matches(target, it.names)) continue;
    const loc = s.items[id];
    if ((where !== "inv" && loc === s.room) || (where !== "room" && loc === "inventory")) return id;
  }
  return null;
}

function clone(s: GameState): GameState { return JSON.parse(JSON.stringify(s)) as GameState; }

export function step(prev: GameState, cmd: Command): StepResult {
  const err = validate(cmd);
  if (err) return { state: prev, text: `[errore di contratto] ${err}`, consumedTurn: false };
  if (prev.ended) return { state: prev, text: "L'avventura è conclusa. Usa 'new' per ricominciare.", consumedTurn: false };
  if (cmd.confidence < LOW_CONFIDENCE && cmd.action !== "INVALID")
    return { state: prev, text: "Non sono sicuro di aver capito. Puoi dirlo in un altro modo?", consumedTurn: false };

  const s = clone(prev);
  const room = ROOMS[s.room]!;
  const buio = alBuio(s);
  const out = (text: string, consumed = true): StepResult => {
    if (!consumed) return { state: prev, text, consumedTurn: false };
    s.turn += 1;
    if (s.flags.lanterna_accesa && !s.ended) {
      const prima = s.oil;
      s.oil -= ROOMS[s.room]!.umido ? 2 : 1;
      if (s.oil <= 0) {
        s.flags.lanterna_accesa = false;
        text += ROOMS[s.room]!.buio
          ? "\n\nLa fiamma trema e si spegne: l'olio è finito. Il buio è totale. Senza riaccenderla puoi solo risalire a tentoni."
          : "\n\nLa fiamma trema e si spegne: l'olio è finito.";
      } else if (prima > 5 && s.oil <= 5) {
        text += "\n\nLa fiamma si abbassa: nella lanterna resta poco olio.";
      }
    }
    return { state: s, text, consumedTurn: true };
  };
  const t = cmd.target;

  if (buio && !(cmd.action === "MOVE" && (cmd.direction === "UP" || (!cmd.direction && t && matches(t, ROOMS.sala!.names))))) {
    const luce = ["lanterna", "acciarino", "olio"].flatMap(i => ITEMS[i]!.names);
    const riaccende = cmd.action === "USE" && [t, cmd.parameters.on].some(x => typeof x === "string" && matches(x, luce));
    if (!riaccende && cmd.action !== "INVENTORY" && cmd.action !== "INVALID")
      return out("Nel buio non distingui nulla. Puoi risalire a tentoni o, se hai ancora olio, riaccendere la lanterna.");
  }

  switch (cmd.action) {
    case "INVALID": return out("Non capisco cosa vuoi fare.", false);
    case "LOOK": return out(describeRoom(s));
    case "INVENTORY": {
      const inv = Object.entries(s.items).filter(([, l]) => l === "inventory").map(([id]) => {
        const lit = id === "lanterna" && s.flags.lanterna_accesa ? " (accesa)" : "";
        return ITEMS[id]!.name + lit;
      });
      return out(inv.length ? `Porti con te: ${inv.join(", ")}.` : "Non porti nulla.", false);
    }
    case "MOVE": {
      if (buio) { s.room = "sala"; return out(`Segui il muro con una mano sola e risali a tentoni.\n\n${describeRoom(s)}`); }
      if (t && (matches(t, ACQUA) || (room.pozzo && matches(t, ["pozzo"])))) {
        if (s.room !== "ponte" && !room.pozzo) return out("Qui non c'è acqua in cui tuffarsi.");
        if (cmd.direction !== "DOWN" && room.pozzo)
          return out("Ti sporgi sul pozzo. L'acqua nera è immobile. Da sotto, qualcuno bussa due volte, educatamente.");
        if (cmd.direction !== "DOWN")
          return out("Ti affacci dal parapetto. L'acqua nera è liscia come un vetro e ha l'aria di aspettare che qualcuno si tuffi.");
        const conSigillo = s.items.sigillo === "inventory";
        if (conSigillo) s.items.sigillo = "consumed";
        const testo = (room.pozzo ? "Il pozzo, scopri, comunica con il fossato.\n\n" : "") + finale(s, "tuffo");
        return out(conSigillo ? testo.replace("\n\nFINE", "\nIl sigillo che avevi in tasca, invece, se lo sono tenuto. Da quella notte, intorno al castello, è tornato il vento.\n\nFINE") : testo);
      }
      let dir = cmd.direction;
      if (!dir && t) dir = (Object.entries(room.exits).find(([d, e]) => usciteVisibili(s).includes(d as Direction) && ROOMS[e!.to] && matches(t, [...ROOMS[e!.to]!.names, ...(e!.names ?? [])]))?.[0] ?? null) as typeof dir;
      if (!dir) return out("Dove vuoi andare?", false);
      const exit = room.exits[dir];
      if (!exit || !usciteVisibili(s).includes(dir)) return out(`Non puoi andare verso ${DIR_IT[dir]}.`);
      if (exit.lockedBy && !s.flags[exit.lockedBy]) return out(exit.lockedText ?? "Il passaggio è bloccato.");
      if (exit.to === EXIT_ROOM) return out(finale(s, s.items.sigillo === "inventory" ? "fuga" : "abbandono"));
      s.room = exit.to;
      const first = !s.visited.includes(exit.to);
      if (first) s.visited.push(exit.to);
      if (ROOMS[s.room]!.pozzo && s.flags.lanterna_accesa) {
        s.oil -= SPRUZZO;
        return out(`${describeRoom(s)}\n\nQualcosa si muove sott'acqua e uno spruzzo colpisce la lanterna: la fiamma vacilla e un po' d'olio va perso.`);
      }
      return out(describeRoom(s));
    }
    case "TAKE": {
      if (!t) return out("Cosa vuoi prendere?", false);
      if (s.room === "libreria" && LIBRO_GENERICO.test(norm(t))) return out(`Quale? Sugli scaffali restano ${titoli(s)}.`, false);
      const libro = trovaLibro(s, t);
      if (libro && s.items[libro] === "inventory") return out("Ce l'hai già.");
      if (libro === "libro_porte") return out(apriPassaggio(s));
      if (libro) {
        s.items[libro] = "inventory";
        const preso = `Prendi ${ITEMS[libro]!.name}.`;
        if (libro !== "libro_pietre") return out(preso);
        return out(s.flags.miele
          ? `${preso} Sarà il miele, ma il libro ti si apre in mano alla pagina giusta.\n${sfoglia(s, libro)}`
          : `${preso} Tra le pagine c'è qualcosa, ma sono duecento: bisognerebbe sfogliarlo.`);
      }
      if (findItem(s, t, "inv")) return out("Ce l'hai già.");
      const id = findItem(s, t, "room");
      if (!id) {
        if (s.room === "sala" && portata(t)) return out("Meglio lasciarlo sulla tavola. Portarsi via gli avanzi di un banchetto maledetto è da maleducati.");
        if (room.scenery.some(sc => matches(t, sc.names))) return out("Non è qualcosa che puoi portare via.");
        if (room.npc && matches(t, NPCS[room.npc]!.names)) return out("Le tue mani lo attraversano come nebbia.");
        return out("Non vedi niente del genere qui.");
      }
      s.items[id] = "inventory";
      return out(`Prendi ${ITEMS[id]!.name}.`);
    }
    case "EXAMINE": {
      if (!t) return out(describeRoom(s));
      if (s.room === "libreria" && LIBRO_GENERICO.test(norm(t)) && !trovaLibro(s, t))
        return out(titoli(s) ? `Sui dorsi leggi: ${titoli(s)}.` : "Gli scaffali sono vuoti.");
      if (s.room === "libreria" && s.flags.passaggio && matches(t, ["passaggio", "scala", "passaggio segreto"]))
        return out("Gradini stretti e consumati, che scendono verso la cripta. Qualcuno li ha usati spesso.");
      const libro = trovaLibro(s, t);
      if (libro) return out(`${ITEMS[libro]!.name}. ${ITEMS[libro]!.text}`);
      if (room.pozzo && matches(t, [...ACQUA, "pozzo"]))
        return out("L'acqua arriva fino all'orlo e non riflette la lanterna. In compenso riflette te, con un attimo di ritardo.");
      const id = findItem(s, t, "any");
      if (id) {
        let extra = "";
        if (id === "lanterna") extra = s.flags.lanterna_accesa ? ` Arde di una luce ferma: olio per circa ${s.oil} turni.` : " È spenta.";
        if (id === "sigillo" && !s.flags.clue_incisione)
          extra = " Il retro è coperto da una patina scura e compatta: sotto si intuiscono dei segni incisi, illeggibili così.";
        if (id === "sigillo" && s.flags.clue_incisione)
          extra = " Sul retro, sotto la patina consumata: «…PONE… SERRA…».";
        if (ITEMS[id]!.clue) s.flags[`clue_${ITEMS[id]!.clue}`] = true;
        return out(ITEMS[id]!.text + extra);
      }
      const piatto = s.room === "sala" && !matches(t, ["coppa", "coppe"]) ? portata(t) : undefined;   // le coppe sono l'indizio
      if (piatto) return out(piatto.text);
      const sc = room.scenery.find(x => matches(t, x.names));
      if (sc) {
        if (sc.clue) s.flags[`clue_${sc.clue}`] = true;
        if (sc.reveals && s.items[sc.reveals] === "hidden") {
          s.items[sc.reveals] = s.room;
          return out(`${sc.text} ${sc.revealText ?? ""}`.trim());
        }
        return out(sc.text);
      }
      if (room.npc && matches(t, NPCS[room.npc]!.names)) return out(NPCS[room.npc]!.text);
      if (matches(t, room.names)) return out(describeRoom(s));
      return out("Non vedi niente del genere qui.");
    }
    case "TALK": {
      if (!room.npc || (t && !matches(t, NPCS[room.npc]!.names))) return out("Nessuno ti risponde. Solo il silenzio del castello.");
      const npc = NPCS[room.npc]!;
      const n = s.talk[room.npc] ?? 0;
      s.talk[room.npc] = n + 1;
      const battute = insight(s) >= 3 ? npc.unmasked : npc.lines;
      return out(battute[Math.min(n, battute.length - 1)]!);
    }
    case "USE": {
      // Leggere e sfogliare arrivano come USE … on "pagine". Solo i libri vanno sfogliati: il resto basta guardarlo.
      const pagine = cmd.parameters.on !== undefined && matches(String(cmd.parameters.on), ["pagine", "pagina"]);
      const libro = t ? trovaLibro(s, t) : null;
      if (libro && pagine) return out(sfoglia(s, libro));
      if (libro && cmd.parameters.on === undefined)
        return out(libro === "libro_porte" ? apriPassaggio(s) : `Apri ${ITEMS[libro]!.name} a caso e capiti su una pagina qualunque. Per trovarci qualcosa va sfogliato.`);
      if (t && s.room === "libreria" && LIBRO_GENERICO.test(norm(t)) && !/^(?:titoli|dorsi|scaffal[ei])$/.test(norm(t)))
        return out(`Quale? Sugli scaffali restano ${titoli(s)}.`, false);
      if (pagine) return step(prev, { ...cmd, action: "EXAMINE", parameters: {} });
    }
    return useCmd(s, t, cmd.parameters.on ?? null, out);
  }
}

const portata = (t: string) => TAVOLA.find(p => matches(t, p.names));

function useCmd(s: GameState, t: string | null, on: string | null, out: (x: string, c?: boolean) => StepResult): StepResult {
  if (!t) return out("Cosa vuoi usare?", false);
  // Gli interpreti invertono spesso i due argomenti ("getta il sigillo nel fossato"): se l'oggetto
  // impugnato sta in `on`, si scambiano invece di rispondere che non lo possiedi.
  if (on !== null && !findItem(s, t, "inv") && findItem(s, on, "inv")) { const x = t; t = on; on = x; }
  if (s.room === "sala" && !findItem(s, t, "inv")) {              // usare una portata è mangiarla o berla
    if (matches(t, ["cibo", "banchetto", "tavola", "tavolo", "piatti"]))
      return out("Che cosa, di preciso? Sulla tavola ci sono arrosto, pane, vino e una ciotola di miele.", false);
    const p = portata(t);
    if (p?.sicura) {
      if (s.flags.miele) return out("Ancora? La ciotola è quasi vuota e il castello comincia a sembrarti accogliente. È il momento di smettere, orso.");
      s.flags.miele = true;
      return out(p.mangiata);
    }
    if (p) return out(`${p.mangiata}\n\n${finale(s, "banchetto")}`);
  }
  const id = findItem(s, t, "inv");
  if (!id) return findItem(s, t, "room") ? out("Dovresti prima prenderlo.") : out("Non hai niente del genere.");
  const onIs = (...names: string[]) => on !== null && matches(on, names);
  const has = (x: string) => s.items[x] === "inventory";

  if (id === "sigillo" && onIs("lanterna", "fiamma", "fuoco", "lume", "patina", "camino")) {
    if (s.flags.clue_incisione) return out("Hai già scoperto ciò che la patina nascondeva.");
    if (!s.flags.lanterna_accesa) return out("Ti servirebbe una fiamma per scaldarlo.");
    s.flags.clue_incisione = true;
    return out("Tieni il sigillo sulla fiamma finché la patina si stacca a scaglie. Sotto, l'incisione è consumata e ne restano due parole: «…PONE… SERRA…».");
  }
  if (id === "leva" && (on === null || onIs("sarcofago", "tomba", "coperchio", "pietra", "cassa"))) {
    if (s.room !== "cripta") return out("Qui non c'è niente da forzare.");
    return out(finale(s, has("sigillo") ? "liberato" : "imprigionato"));
  }
  if (id === "sigillo" && onIs("incudine")) {
    if (s.room !== "fucina") return out("Qui non c'è nessuna incudine.");
    s.items.sigillo = "consumed";
    return out("Appoggi il sigillo sull'incudine e lo spezzi con un colpo secco.\n\n" + finale(s, "spezzato"));
  }
  if (id === "olio" && (on === null || onIs(...ITEMS.lanterna!.names))) {
    if (!has("lanterna")) return out("Non hai una lanterna da riempire.");
    s.items.olio = "consumed"; s.oil += OIL_REFILL;
    return out("Rompi la cera e riempi il serbatoio della lanterna. Olio per un bel pezzo.");
  }
  if (id === "lanterna" && s.flags.lanterna_accesa && (on === null || onIs(...ITEMS.lanterna!.names))) {
    s.flags.lanterna_accesa = false;
    return out("Soffi sullo stoppino. La lanterna si spegne, e l'olio smette di consumarsi.");
  }
  // Accendere la lanterna: acciarino + lanterna, in qualunque ordine.
  if ((id === "acciarino" && (on === null || onIs(...ITEMS.lanterna!.names))) ||
      (id === "lanterna" && (on === null || onIs(...ITEMS.acciarino!.names)))) {
    if (!has("lanterna")) return out("Non hai niente da accendere.");
    if (!has("acciarino")) return out("Ti serve qualcosa per accenderla.");
    if (s.flags.lanterna_accesa) return out("La lanterna è già accesa.");
    if (s.oil <= 0) return out("Lo stoppino è asciutto: nella lanterna non c'è più olio.");
    s.flags.lanterna_accesa = true;
    return out("Batti l'acciarino. Alla terza scintilla lo stoppino prende fuoco: la lanterna arde di una luce gialla e ferma.");
  }
  if (id === "chiave_ferro" && (on === null || onIs("porta", "porta di quercia", "serratura", "torre"))) {
    if (s.room !== "sala") return out("Non c'è nessuna serratura adatta qui.");
    if (s.flags.porta_torre_aperta) return out("La porta è già aperta.");
    s.flags.porta_torre_aperta = true;
    return out("La chiave gira con uno schiocco secco. La porta di quercia si apre sulla scala della torre.");
  }
  if (id === "sigillo" && on === null && s.room === "ponte")
    return out("Ti fermi sul ponte con il sigillo in mano. Sotto di te l'acqua nera non restituisce mai niente.");
  if (id === "sigillo" && (on === null || onIs("sarcofago", "tomba", "coperchio", "incavo", "mani"))) {
    if (s.room !== "cripta") return out("Non c'è nulla qui in cui il sigillo possa entrare.");
    s.items.sigillo = "consumed";
    return out(finale(s, "sigillo"));
  }
  if (id === "sigillo" && onIs(...ACQUA, "altare", "pietra", "spigolo")) {
    if (s.room === "ponte" && onIs(...ACQUA)) {
      s.items.sigillo = "consumed";
      return out("Lasci cadere il sigillo nell'acqua nera.\n\n" + finale(s, "spezzato"));
    }
    if (s.room === "cappella" && onIs("altare", "pietra", "spigolo")) {
      s.items.sigillo = "consumed";
      return out("Batti il sigillo contro lo spigolo dell'altare finché l'argento si spacca in due.\n\n" + finale(s, "spezzato"));
    }
    return out("Qui non c'è niente del genere.");
  }
  return out("Non succede nulla.");
}

/** Ricostruzione deterministica dello stato dal log dei comandi. */
export function replay(log: Command[]): GameState {
  let s = initialState();
  for (const c of log) s = step(s, c).state;
  return s;
}
