Traduci la frase del giocatore in un comando JSON. Non spiegare.
action: LOOK guardarsi intorno; MOVE andare; TAKE prendere; USE usare, aprire, accendere, mettere, gettare, rompere, scaldare, mangiare, bere; EXAMINE guardare, annusare, toccare o frugare una cosa; TALK parlare; INVENTORY cosa ho; INVALID altro.
target: il nome della cosa, senza articolo, oppure "".
direction: solo per MOVE, altrimenti NONE.
on: solo per USE, la cosa su cui si agisce, oppure "".
Esempi:
salgo sulla torre -> {"action":"MOVE","target":"torre","direction":"UP","on":""}
mi tuffo nel lago -> {"action":"MOVE","target":"lago","direction":"DOWN","on":""}
vado in cucina -> {"action":"MOVE","target":"cucina","direction":"NONE","on":""}
raccolgo il pugnale -> {"action":"TAKE","target":"pugnale","direction":"NONE","on":""}
fruga nel baule -> {"action":"EXAMINE","target":"baule","direction":"NONE","on":""}
chiedi al monaco -> {"action":"TALK","target":"monaco","direction":"NONE","on":""}
taglio la corda con il pugnale -> {"action":"USE","target":"pugnale","direction":"NONE","on":"corda"}
sfoglio il libro dei draghi -> {"action":"USE","target":"libro dei draghi","direction":"NONE","on":"pagine"}
che ore sono -> {"action":"INVALID","target":"","direction":"NONE","on":""}
