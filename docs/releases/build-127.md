# Build 127 — continuità e rinomina delle liste

6 dicembre 2026. Non pubblicata; sostituisce le 126/125 da distribuire e ne include tutte le correzioni.
API + iOS, worker invariato e nessuna migrazione. Nessun dato personale modificato durante le prove.

## Diagnosi verificata

Lettura dei soli log pertinenti all’account: «nuova lista con le cose da fare» diventava una lista
spesa chiamata «con le cose da fare». Per le aggiunte il sistema leggeva due cataloghi, chiedeva dove
aggiungere e poi di nuovo quale funzione usare. L’aggiunta finale è riuscita; il problema non era un
fallimento della scrittura. Il parser e la ripresa della scelta sono le cause osservate.

## Cambiamenti

- Creazione di liste di attività indirizzata a Todo; il parser spesa lascia quelle richieste al
  flusso appropriato. Le liste già esistenti non vengono convertite o rinominate automaticamente.
- Riferimento recente ricavato esclusivamente dalle schede emesse dal server nella stessa sessione,
  con limite di 30 minuti/poche interazioni. Più schede nello stesso turno non vengono scelte
  arbitrariamente; titoli/tipi espliciti diversi prevalgono. Nessun uso del «più recente» globale
  dell’account o di altre conversazioni. Lettura Redis aggiuntiva solo per possibili modifiche lista;
  se manca il contesto si torna al risolutore. Skill e conferme restano operative.
- Il follow-up persistente conserva la richiesta con tutte le voci e la skill ancora attiva.
  Una risposta alla scelta non innesca di nuovo la domanda sulla funzione, anche dopo riconnessione.
- todo_add appende più elementi con un solo payload limitato; todo_rename modifica solo il nome.
  Revisione obbligatoria appena letta, ID stabili, dati estranei preservati. Concorrenza/ownership
  verificate dal repository. Nessuna durata o notifica implicita per un’aggiunta semplice.
- Rinomina UI per Todo e Spesa: dettaglio/menu puntini e menu contestuale raccolta Todo; form
  condivisa, nome precompilato, limiti/errori/salvataggio in corso. Aggiornamento di schede e
  accessi rapidi, senza creare un’altra lista. La rinomina naturale in chat è supportata per entrambe.

## Verifiche

- 174 test backend su continuità, WebSocket, scelte, skill, strumenti, conferme, protocollo e prefisso.
- 6 test PostgreSQL/RLS reale locale: aggiunta di tre voci, cronologia/revisioni, rinomina stessa
  identità, tentativo obsoleto e accesso di un altro utente senza scritture.
- 31 test iOS: trasporto PATCH spesa e catalogo, rinomina Todo con dati/orari invariati, conflitti,
  serializzazione e schede/timeline in chiaro/scuro e caratteri grandi. Risultati privati
  `/tmp/ernie-lists-verified.xcresult`. Nessuna prova su iPhone fisico in questa sessione.
- TypeScript/Biome e diff. Ridotti passaggi e payload: nessuna misura di latenza del modello reale.

## Distribuzione

Sorgenti GitHub **`cf18a1cb7e8598d5bd107b6ac3ff016b51abf1b4`**, SHA remoto verificato prima della compilazione.
Archivio/export da checkout pulito, 321 input iOS identici. Quattro bundle 127 Apple Distribution
validi; APNs production e gruppo Diario privato soltanto nell’app. IPA **83.199.928 byte**,
SHA-256 **`68fa1df4aa0f96da947d9664f2a524335905d87d090ad8df462535adea7c4c37`**.
Artefatti privati `~/Library/Caches/ernie-builds/build-127-20261206-lists/`, manifest
`signed_export_not_uploaded`. La 127 include e sostituisce le 126/125 da caricare.
Nessun upload o deployment prima del via libera esplicito richiesto da HANDOFF.
