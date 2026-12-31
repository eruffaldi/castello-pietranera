import type { Direction } from "./types.js";

export interface Exit { to: string; lockedBy?: string; lockedText?: string; /** Invisibile finché il flag non è attivo. */ hiddenBy?: string; }
export interface Scenery { names: string[]; text: string; reveals?: string; revealText?: string; clue?: string; }
export interface Room {
  name: string;
  names: string[];                 // alias usati per MOVE con target
  text: string;
  exits: Partial<Record<Direction, Exit>>;
  scenery: Scenery[];
  npc?: string;
}
/** Un libro della libreria: `chiavi` lo riconoscono dopo «libro», «trattato», «volume»; `pagina` si trova solo sfogliandolo. */
export interface Libro { titolo: string; chiavi: string[]; pagina: string; }
export interface Item { name: string; names: string[]; text: string; start: string; clue?: string; needsLight?: boolean; libro?: Libro; }
export interface Npc { name: string; names: string[]; text: string; lines: string[]; unmasked: string[]; }

/** Versione dei contenuti: mondo, testi, enigmi, finali (flusso separato dal codice). */
export const STORY_VERSION = "1.5.0";

export const START_ROOM = "ponte";
/** Nomi dell'acqua del fossato: tuffarcisi è MOVE con uno di questi e direzione DOWN. */
export const ACQUA = ["fossato", "acqua", "acqua nera", "fossa"];
/** Ciò che resta sulla tavola della sala. Guardare, annusare e toccare è innocuo e avverte; mangiare no, tranne il miele. */
export interface Portata { names: string[]; text: string; mangiata: string; sicura?: boolean; }
export const TAVOLA: Portata[] = [
  { names: ["vino", "coppa di vino", "coppa", "coppe", "calice"],
    text: "Rosso quasi nero, e non è calato di un dito in tutti questi anni. Avvicini il naso: sotto l'aceto c'è un odore di mandorla amara.",
    mangiata: "Alzi la coppa alla salute di nessuno e bevi. Sa di mandorla amara, con un finale lungo. Il finale è il tuo." },
  { names: ["arrosto", "carne", "arrosti"],
    text: "Un arrosto che ha conservato la forma per pura ostinazione. Ha un luccichio bluastro che la carne, di solito, non ha.",
    mangiata: "Stacchi un boccone di arrosto. Lui è durato secoli. Tu un po' meno." },
  { names: ["pane", "pagnotta"],
    text: "Una pagnotta dura come una tegola, velata di verde. Accanto c'è un topo rinsecchito, con una briciola ancora tra i denti.",
    mangiata: "Spezzi il pane, che fa il rumore di una tegola, e ne mandi giù un pezzo. Il pane regge benissimo. Tu no." },
  { names: ["miele", "ciotola di miele", "ciotola"], sicura: true,
    text: "Una ciotola di miele, lucido e dorato come versato stamattina. È l'unica cosa sulla tavola che il tempo non ha toccato. Viene da chiedersi perché.",
    mangiata: "Affondi un dito nel miele e lo assaggi. È buono come il primo giorno: il miele non sa invecchiare.\nSei sopravvissuto. Anzi, questo posto ti sembra perfino un pochino più allegro. Ma quanto miele hai mangiato? Sei un orso?\nIn compenso hai la testa limpidissima." },
];
export const LOW_CONFIDENCE = 0.5;
export const EXIT_ROOM = "__uscita";      // oltre il ponte: fine della partita
export const OIL_START = 25;              // turni di luce iniziali
export const OIL_REFILL = 25;

/** Indizi che, messi insieme, rivelano chi ha davvero stretto il patto. */
export const CLUES = ["coppe", "lapide", "lettera", "mani", "incisione", "trattato"] as const;
export type Clue = (typeof CLUES)[number];

export const ITEMS: Record<string, Item> = {
  lanterna: { name: "una lanterna di ottone", names: ["lanterna", "lume", "lampada"], start: "stalle",
    text: "Una lanterna di ottone annerito. Lo stoppino è ancora buono." },
  acciarino: { name: "un acciarino", names: ["acciarino", "pietra focaia", "focaia"], start: "hidden",
    text: "Acciarino e pietra focaia, avvolti in un panno cerato. Farebbero ancora scintille." },
  olio: { name: "una giara d'olio", names: ["olio", "giara", "giara d'olio"], start: "hidden",
    text: "Una giara sigillata con la cera. Dentro, olio di lampada ancora limpido." },
  chiave_ferro: { name: "una chiave di ferro", names: ["chiave", "chiave di ferro", "chiave ferro"], start: "hidden",
    text: "Una chiave pesante, con l'impugnatura a forma di torre." },
  lettera: { name: "una lettera non spedita", names: ["lettera", "foglio", "missiva"], start: "hidden", clue: "lettera",
    text: "Grafia del conte, interrotta a metà riga: «Sorella, non temo la pietra. Temo chi siede alla mia destra e mi versa da bere. Se questa lettera parte, è perché non ho più» — qui l'inchiostro finisce." },
  leva: { name: "una leva di ferro", names: ["leva", "leva di ferro", "ferro", "barra", "sbarra", "piede di porco"], start: "fucina",
    text: "Una barra di ferro forgiata a scalpello a un'estremità. Pesa, ed è l'unico attrezzo della fucina che nessuno ha portato via." },
  libro_pietre: { name: "«Della buona educazione delle pietre»", names: ["educazione delle pietre", "buona educazione"], start: "libreria", clue: "trattato",
    text: "Un trattato in cuoio grigio. Il titolo è serissimo. Tra le pagine deve esserci qualcosa: il volume non si chiude bene.",
    libro: { titolo: "Della buona educazione delle pietre", chiavi: ["pietre", "pietra", "educazione"],
      pagina: "Duecento pagine su come salutare un macigno senza offenderlo. Poi, a pagina 113, una mano diversa ha scritto fitto nel margine:\n«La pietra di casa tiene un ospite solo. Chi PONE il sigillo SERRA chi sta dentro, per sempre, e scioglie chi aspetta fuori. Chi lo tiene con sé, la pietra non lo trattiene.»" } },
  libro_porte: { name: "«Cinquanta modi di aprire una porta senza toccarla»", names: ["cinquanta modi"], start: "libreria",
    text: "Un volume sottile. È l'unico della fila senza polvere sul dorso, come se qualcuno lo tirasse fuori spesso.",
    libro: { titolo: "Cinquanta modi di aprire una porta senza toccarla", chiavi: ["porte", "porta", "cinquanta", "modi"], pagina: "" } },
  libro_corvo: { name: "«Il corvo: amico, nemico o contorno?»", names: ["corvo"], start: "libreria",
    text: "In copertina un corvo guarda il lettore con aria preoccupata.",
    libro: { titolo: "Il corvo: amico, nemico o contorno?", chiavi: ["corvo", "corvi"],
      pagina: "L'autore propende per l'amicizia fino a pagina 40. Da pagina 41 ci sono le ricette." } },
  libro_silenzio: { name: "«Trattato sul silenzio, volume secondo»", names: ["silenzio"], start: "libreria",
    text: "Il sottotitolo precisa: «Il volume primo non si è fatto sentire».",
    libro: { titolo: "Trattato sul silenzio, volume secondo", chiavi: ["silenzio", "secondo"],
      pagina: "Trecento pagine bianche. In fondo, minuscolo: «Grazie per non aver chiesto»." } },
  libro_zuppe: { name: "«Zuppe per assediati»", names: ["zuppe"], start: "libreria",
    text: "La copertina è macchiata. Meglio non chiedersi di cosa.",
    libro: { titolo: "Zuppe per assediati", chiavi: ["zuppe", "zuppa", "assediati"],
      pagina: "Le ricette partono dalla cipolla e finiscono con gli stivali. Una nota a margine: «Quando tutto il resto è andato a male, il miele no. E schiarisce le idee meglio di una notte di sonno»." } },
  libro_genealogia: { name: "«Genealogia dei Pietranera, con omissioni»", names: ["genealogia"], start: "libreria",
    text: "Un albero genealogico rilegato. Alcuni rami sono stati potati con le forbici.",
    libro: { titolo: "Genealogia dei Pietranera, con omissioni", chiavi: ["genealogia", "pietranera", "famiglia", "omissioni"],
      pagina: "L'ultimo nome è Adalberto, senza eredi. Sotto, dove l'albero dovrebbe finire, qualcuno ha disegnato un rametto nuovo e ci ha scritto: «Vilmaro, della servitù. Per ora»." } },
  sigillo: { name: "un sigillo d'argento", names: ["sigillo", "sigillo d'argento", "sigillo argento"], start: "torre",
    text: "Un sigillo d'argento con lo stemma dei Pietranera: un corvo su una pietra spaccata. È freddo al tatto." },
};

export const NPCS: Record<string, Npc> = {
  siniscalco: {
    name: "il fantasma del siniscalco",
    names: ["siniscalco", "fantasma", "spettro", "vilmaro", "vecchio"],
    text: "Una figura pallida in livrea sbiadita. Ti osserva con occhi che hanno smesso di sperare. Sul petto, il distintivo del siniscalco: Vilmaro, custode della casa.",
    lines: [
      "«Il conte volle una pietra più dura del tempo. Ora è la pietra ad avere lui, e noi con lui. Nella cripta, sotto di noi.»",
      "«Il sigillo della casata è in cima alla torre. Riportalo dov'era e ogni cosa tornerà al suo posto. Anch'io.»",
      "«Non attardarti a leggere le vecchie carte, straniero. La casa mente più dei morti.»",
    ],
    unmasked: [
      "«Hai letto troppo.» La livrea sembra improvvisamente pulita, senza polvere. «Sì: gli versavo io da bere. Volevo la casa, e la pietra me l'ha data. Ma la pietra vuole sempre qualcuno dentro, e quel posto adesso è mio.»",
      "«Posa il sigillo sulla tomba e il cambio è fatto: lui resta, io esco. Spezzalo, e tornerò ad essere ciò che sono già: niente.»",
    ],
  },
};

export const ROOMS: Record<string, Room> = {
  ponte: {
    name: "Ponte levatoio", names: ["ponte", "ponte levatoio", "ingresso"],
    text: "Il ponte levatoio è abbassato sopra un fossato di acqua nera e immobile. Oltre l'arco, a nord, il cortile di Pietranera. A sud, la strada da cui sei venuto.",
    exits: { NORTH: { to: "cortile" }, SOUTH: { to: EXIT_ROOM } },
    scenery: [{ names: ACQUA, text: "L'acqua non riflette nulla. Nemmeno te. Qualunque cosa vi cada dentro, non risale." },
              { names: ["arco", "castello", "mura", "strada"], text: "Pietra scura, quasi nera, lisciata dalla pioggia. Nessuna sentinella sulle mura." }],
  },
  cortile: {
    name: "Cortile", names: ["cortile"],
    text: "Un cortile lastricato invaso dalle erbacce. A nord il portone della sala grande, a est le stalle, a ovest una piccola cappella. A sud, il ponte levatoio.",
    exits: { SOUTH: { to: "ponte" }, NORTH: { to: "sala" }, EAST: { to: "stalle" }, WEST: { to: "cappella" } },
    scenery: [{ names: ["erbacce", "erba", "lastricato"], text: "Crescono solo tra le pietre, in linee dritte, come se qualcosa le avesse seminate." }],
  },
  stalle: {
    name: "Stalle", names: ["stalle", "stalla"],
    text: "Box vuoti, paglia marcita, finimenti appesi a chiodi arrugginiti. Una mangiatoia di legno corre lungo la parete. L'uscita è a ovest; a nord un passaggio basso porta alla fucina.",
    exits: { WEST: { to: "cortile" }, NORTH: { to: "fucina" } },
    scenery: [{ names: ["mangiatoia", "fieno"], text: "Legno scuro e fieno secco.", reveals: "acciarino",
                revealText: "Frugando nel fieno trovi un acciarino avvolto in un panno cerato." },
              { names: ["paglia", "box"], text: "Paglia marcita, accatastata in un angolo.", reveals: "olio",
                revealText: "Sotto la paglia, appoggiata alla parete, c'è una giara d'olio da lampada." },
              { names: ["finimenti", "chiodi"], text: "Cuoio indurito. Nessun cavallo è stato qui da anni." }],
  },
  fucina: {
    name: "Fucina", names: ["fucina", "forgia", "officina", "fabbro"],
    text: "La forgia del maniscalco: carboni spenti, un'incudine annerita, ganci vuoti alle pareti. Qualcuno ha inciso parole nell'intonaco. Le stalle sono a sud.",
    exits: { SOUTH: { to: "stalle" } },
    scenery: [{ names: ["parole", "intonaco", "scritta", "incisione", "parete", "muro"],
                text: "Lettere scavate in fretta, con una punta: «HO PROVATO COL FERRO. IL FERRO APRE MA NON TRATTIENE. LA PIETRA VUOLE SEMPRE QUALCUNO»." },
              { names: ["incudine"], text: "Ferro su ferro, segnata da mille colpi. Ci si potrebbe spaccare sopra qualcosa di più tenero." },
              { names: ["carboni", "forgia", "ganci"], text: "Freddi da secoli. Gli attrezzi sono spariti tutti, tranne uno." }],
  },
  cappella: {
    name: "Cappella", names: ["cappella", "chiesa"],
    text: "Una cappella stretta, panche rovesciate, un altare di pietra sotto una vetrata incrinata. Nel pavimento, una lapide. L'uscita è a est.",
    exits: { EAST: { to: "cortile" } },
    scenery: [{ names: ["altare"], text: "Il piano dell'altare è coperto di polvere.", reveals: "chiave_ferro",
                revealText: "Sotto la tovaglia sbrindellata, dietro il crocifisso, c'è una chiave di ferro." },
              { names: ["lapide", "pavimento", "iscrizione"], clue: "lapide",
                text: "«ADALBERTO DI PIETRANERA — morto la notte del banchetto di San Martino». Sotto, aggiunta più tardi, con altra mano: «VILMARO, SINISCALCO — sopravvissuto al suo signore di tre inverni»." },
              { names: ["vetrata", "finestra"], text: "Raffigura un corvo che porta una pietra. La crepa gli attraversa il cuore, non le ali." },
              { names: ["panche"], text: "Rovesciate tutte verso l'uscita, come in una fuga." }],
  },
  sala: {
    name: "Sala grande", names: ["sala", "sala grande", "salone"],
    text: "Un salone con un camino spento e un lungo tavolo apparecchiato per un banchetto mai finito. Una scala sale verso la torre, dietro una porta di quercia; un'altra scende verso la cripta. A ovest una porticina dà sulla libreria. A sud, il cortile.",
    exits: { SOUTH: { to: "cortile" }, WEST: { to: "libreria" },
             UP: { to: "torre", lockedBy: "porta_torre_aperta", lockedText: "La porta di quercia della torre è chiusa a chiave." },
             DOWN: { to: "cripta", lockedBy: "lanterna_accesa", lockedText: "Le scale scendono in un buio assoluto. Senza una luce non ti azzardi." } },
    scenery: [{ names: ["camino", "cenere"], text: "Cenere fredda. Qualcuno ha inciso nella pietra, in fretta: NON SCENDERE." },
              { names: ["coppe", "coppa", "tavolo", "tavola", "banchetto", "posti", "cibo", "piatti"], clue: "coppe",
                text: "Un arrosto, del pane, del vino e una ciotola di miele. Un topo rinsecchito, che ha cenato per ultimo. Ogni coppa è ancora piena fino all'orlo: nessuno ha fatto in tempo a finire. Una sola è vuota e asciutta, al posto alla destra del capotavola." },
              { names: ["porta", "porta di quercia", "serratura"], text: "Quercia rinforzata con borchie. La serratura è grande, antica." }],
    npc: "siniscalco",
  },
  libreria: {
    name: "Libreria", names: ["libreria", "biblioteca"],
    text: "Scaffali fino al soffitto e un leggio vuoto. L'umidità si è mangiata quasi tutto: si sono salvati pochi libri, con i titoli ancora leggibili sui dorsi. La sala grande è a est.",
    exits: { EAST: { to: "sala" },
             DOWN: { to: "cripta", hiddenBy: "passaggio", lockedBy: "lanterna_accesa", lockedText: "Dietro lo scaffale la scala scende in un buio assoluto. Senza una luce non ti azzardi." } },
    scenery: [{ names: ["leggio"], text: "Sul legno è rimasta l'impronta di un volume grosso, squadrato. Qualcuno lo consultava in piedi, di fretta." },
              { names: ["passaggio", "scala", "passaggio segreto"], text: "Se c'è, non si vede." }],
  },
  torre: {
    name: "Torre", names: ["torre"],
    text: "La stanza in cima alla torre è quasi spoglia: un scrittoio sotto una feritoia, e il vento gelido che entra. La scala scende verso la sala grande.",
    exits: { DOWN: { to: "sala" } },
    scenery: [{ names: ["scrittoio", "tavolino", "cassetto"], text: "Calamaio secco, una penna spezzata.", reveals: "lettera",
                revealText: "Nel cassetto, sotto la carta bianca, c'è una lettera mai spedita." },
              { names: ["feritoia", "finestra"], text: "Vedi la campagna intorno: niente si muove, nemmeno le fronde." }],
  },
  cripta: {
    name: "Cripta", names: ["cripta"],
    text: "Alla luce della lanterna, la cripta si rivela bassa e umida. Al centro, un sarcofago di pietra nera con un incavo sul coperchio. La scala risale verso la sala.",
    exits: { UP: { to: "sala" }, WEST: { to: "libreria", hiddenBy: "passaggio" } },
    scenery: [{ names: ["sarcofago", "tomba", "coperchio", "incavo", "mani"], clue: "mani",
                text: "Sul coperchio è scolpito il conte. Avvicinando la luce vedi ciò che da lontano sembrava devozione: le mani non sono giunte in preghiera, sono legate ai polsi. L'incavo tra loro ha la forma di un sigillo.\nIl coperchio poggia sulla cassa senza malta: un ferro robusto basterebbe a smuoverlo." }],
  },
};
