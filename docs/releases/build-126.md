# Build 126 — spazio alla chat e luoghi da dimenticare

6 dicembre 2026. Non pubblicata. Include anche le correzioni della 125, rimasta non pubblicata.
API + iOS necessari per il comando in chat; widget e worker invariati. Nessuna migrazione.

## Correzioni

- Rimossi dalla chat i pannelli fissi delle attività, la domanda di Abitudini e il selettore
  Maximize. Un solo pulsante con puntini nella testata apre le opzioni: risultati delle attività
  già avviate, domanda sulla sosta, modello/sforzo. Un indicatore segnala risultati/domande.
  «Risposta pronta» era lo stato di un’altra conversazione avviata, non un suggerimento da inviare:
  ora le attività sono etichettate e spiegate dentro il pannello dedicato.
- Dimentica disponibile nella scheda del luogo, con scorrimento laterale e menu nell’elenco.
  Non richiede nome o descrizione. La domanda di Ernie è la prima sezione di Abitudini;
  sono possibili anche il rinvio e l’uscita senza risposta.
- Per la sola domanda sul luogo in sospeso, «scorda», «rimuovi», «dimentica questo luogo»
  e «un’altra volta» usano un’operazione deterministica, separata da promemoria/LLM.
  Nessun luogo viene scelto arbitrariamente se manca la domanda o se è in corso un’altra scelta.
- Dimentica cancella nome, descrizione, collegamento e soste nell’area, invalida le inferenze
  e chiude la domanda. Resta il solo punto cifrato di esclusione per ignorare visite future
  entro 150 m, come dichiarato nell’interfaccia. Non è cancellazione di ogni coordinata.
- La coda locale rimuove solo le osservazioni dell’area esclusa, conservando le altre.
  Modificare un altro luogo non elimina la domanda ancora aperta. Revoca e cifratura preservate.

## Verifiche

- 122 test backend: parsing comandi, WebSocket senza LLM/strumenti promemoria, inferenze,
  PostgreSQL/RLS reale con dati sintetici, isolamento utenti, ripartenza e nuova visita
  nello stesso luogo escluso. Database locale dedicato, nessuna scrittura su account reali.
- 53 test iOS: coda locale, chiusura domanda senza risposta, errori/revoche/sincronizzazione,
  task paralleli e Maximize. Chat reale in hosting con editor nativo attivo, due attività,
  modello manuale e domanda di Abitudini: viewport messaggi 362 pt in chiaro/scuro/Borg,
  320 pt con caratteri accessibili sul simulatore iPhone 17. Le immagini del solo hosting
  non includono la finestra separata della tastiera. Verifica OCR delle opzioni e del pulsante
  Dimentica nella scheda senza nome. Risultati privati `/tmp/ernie-chat-space-verified.xcresult`.
- TypeScript, Biome e diff verificati. Build/versioni e changelog dei quattro bundle 126.

## Distribuzione

Sorgenti GitHub **`50a3ab17f5e959faa90d6ae562b3b28d542feb2a`**, SHA remoto verificato prima della compilazione.
Archivio/export completati da checkout pulito, 321 input iOS identici. Quattro bundle 126
Apple Distribution validi; APNs production e gruppo Diario privato soltanto nell’app.
IPA **83.148.591 byte**, SHA-256
**`b2326608bbc46cafb43674e9cecda999888dc94c984f759dd643d4ce451c9719`**. Artefatti privati
`~/Library/Caches/ernie-builds/build-126-20261206-chat-space/`, manifest
`signed_export_not_uploaded`. La 126 sostituisce la 125 da distribuire: non caricare entrambe.
Nessuna pubblicazione API o TestFlight in questa sessione senza il via libera richiesto da HANDOFF.
Nessun luogo personale escluso o cancellato durante le prove.
