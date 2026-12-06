# Handoff — stato condiviso del progetto

Su Ernie lavorano due agenti: Claude Code sul **Mac Studio** e un altro agente sul **Mac dell'ufficio**. Questo file è il
passaggio di consegne fra loro e va aggiornato **a fine di ogni sessione di lavoro**, nello stesso push delle
modifiche: cosa è cambiato, cosa è pubblicato e dove, cosa resta aperto. Le regole di rilascio sono in
[AGENTS.md](../AGENTS.md), le note di ogni build in [releases](releases/).

### Build 127 — continuità delle liste e rinomina, firmata e pronta da pubblicare

6 dicembre 2026. Log del caso riletti in sola lettura: una richiesta di lista di attività era stata
interpretata dalla skill deterministica come creazione di una lista spesa; due resolve_target,
una scelta su destinatario e una seconda scelta sulla funzione prima dell’aggiunta. Dati personali
non modificati. Corretto il parser: una nuova lista di cose da fare va a Todo, non a Spesa.

Riferimento alla scheda appena mostrata nella stessa sessione (30 minuti, poche interazioni), anche
in replay dopo riconnessione; più candidati o nome/tipo diverso restano da risolvere. Un ID recente
si legge direttamente, senza un’altra elezione di funzione. Il follow-up conserva richiesta e skill
attiva, senza perdere le voci originali. Nuovi tool todo_add e todo_rename: payload limitato, revision
corrente, ID stabili, conservazione delle altre voci/orari. Nessun bypass di policy o attivazione skill.

Rinomina UI condivisa: menu della scheda Spesa, puntini nel dettaglio Todo e pressione prolungata
nella raccolta Todo. Catalogo/accessi rapidi aggiornati. Salvataggi seriali e conflitti preservati.
180 test backend (6 PostgreSQL/RLS reale locale), 31 iOS; TypeScript e Biome senza rilievi. Test
riproducono le tre aggiunte insieme, scelta/ripresa dopo riconnessione, rinomina e dati invariati.
La latenza LLM reale non è stata misurata: è ridotto il numero di passaggi, non promessa una durata.

Versione/changelog 127 dei quattro bundle aggiornati. Include tutti i fix della 126 e 125 non ancora
pubblicati. Nessuna migrazione; servono API e iOS, worker invariato. Pubblicazione API/TestFlight
**non autorizzata né eseguita** in questa sessione. Distribuire solo la 127 dopo approvazione, non
anche la 126. [Dettagli](releases/build-127.md). Modifiche estranee conservate.

Sorgenti GitHub **`cf18a1cb7e8598d5bd107b6ac3ff016b51abf1b4`**, SHA remoto verificato prima dell’archivio.
Checkout pulito e 321 input iOS verificati; archivio/export completati sul Mac ufficio. Quattro
bundle 127 Apple Distribution validi, APNs production, gruppo Diario privato solo nell’app. IPA
**83.199.928 byte**, SHA-256 **`68fa1df4aa0f96da947d9664f2a524335905d87d090ad8df462535adea7c4c37`**.
Artefatti privati `~/Library/Caches/ernie-builds/build-127-20261206-lists/`, manifest
`signed_export_not_uploaded`. Nessun caricamento/deployment eseguito. Ultimo stato pubblico
verificato in questa sessione: API 124 da `35c073e`, worker 122. La 127 è quella da pubblicare
dopo approvazione; non caricare anche 125/126.

### Build 126 — chat libera e luoghi da dimenticare, firmata e pronta da pubblicare

6 dicembre 2026. Corretti gli ingombri della chat: attività già avviate, domanda di Abitudini
e selezione Maximize sono raccolte nei puntini della testata, senza pannelli fissi. Dimentica
direttamente nella scheda del luogo e nell’elenco, senza compilare risposte; domanda in cima alla
sezione Abitudini. Chat «scorda/rimuovi questo luogo» e rinvio deterministici sulla sola domanda
in sospeso. Cifratura e isolamento preservati; rimane un punto di esclusione dichiarato per ignorare
visite future, cancellati nome/descrizione/soste nell’area. Coda locale degli altri luoghi preservata.

122 test backend (26 con PostgreSQL/RLS reale locale), 53 iOS; viewport con editor attivo 362 pt
(320 con caratteri accessibili), chiaro/scuro/Borg, OCR scheda senza nome e opzioni. TypeScript,
Biome e diff. Versione 126/changelog dei quattro bundle aggiornati. Include anche tutti i fix della
125 non pubblicata. Nessun dato personale modificato; nessuna migrazione. API e TestFlight **non
pubblicati** in questa sessione: procedura di rilascio dopo via libera esplicito, come previsto sotto.
[Dettagli e limiti delle prove](releases/build-126.md). Modifiche estranee conservate.

Sorgenti GitHub **`50a3ab17f5e959faa90d6ae562b3b28d542feb2a`**, SHA remoto verificato prima dell’archivio.
Checkout pulito e 321 input verificati; archivio/export completati sul Mac ufficio. Quattro bundle
126 Apple Distribution validi, APNs production, gruppo Diario privato solo nell’app. IPA
**83.148.591 byte**, SHA-256 **`b2326608bbc46cafb43674e9cecda999888dc94c984f759dd643d4ce451c9719`**.
Artefatti privati `~/Library/Caches/ernie-builds/build-126-20261206-chat-space/`.
Stato `signed_export_not_uploaded`: **nessun upload o deployment eseguito**. La 126 include la
125 ed è quella da distribuire dopo approvazione; non caricare anche la 125.

### Build 125 — chat senza elenchi ripetuti, firmata e pronta da pubblicare

19 novembre 2026. Prova iPhone riletta in sola lettura: due rettifiche del luogo riuscite sullo stesso
promemoria, orari invariati; entrambe le conferme approvate (26 e 8 secondi), **scadenza non provata**.
Causa dei due impegni riproposti: `reminder_list` mostrava sempre il proprio risultato, anche durante
la lettura interna prima di una rettifica. Nessuna modifica ai dati personali in questa sessione.

Ora le letture sono silenziose, `show:true` mostra l’elenco solo su richiesta. Le rettifiche inviano
`replacesId` (opzionale): il client aggiorna la scheda nella posizione originale, anche se cambia id;
nessuna copia in fondo, anche passando da modifica nel widget a modifica in chat. Dopo `/clear` o se manca la scheda compare solo l’impegno aggiornato.
Conferme compatte con dettagli/consenso permanente raccolti sotto Dettagli; avvertenze esterne e
motivi non standard preservati. Istruzioni al modello per risposte più brevi e distinzione fra stato
osservato ed esito di azioni precedenti; non un taglio rigido della risposta.

73 test backend, 39 iOS, TypeScript/Biome e diff. Due prove reali Sonnet con strumenti sintetici:
lettura interna senza elenco e visualizzazione esplicita corretta. Resta un breve preambolo nella
rettifica: non promettere una sola frase sempre. Build 125/changelog aggiornati, sorgenti GitHub
**`1ec843207d019a65fe57caf20d5dd25c31d8bdb3`**, SHA remoto verificato prima dell’archivio.
Archive/export da checkout pulito, 321 input verificati e quattro bundle 125 Apple Distribution validi;
APNs production e Diario privato soltanto nell’app. IPA **83.122.933 byte**, SHA-256
**`e9f0eb6e3cb85b9f639847f9c279cda61f465f877d46c2b40deea8e505468007`**.
Artefatti privati ufficio `~/Library/Caches/ernie-builds/build-125-20261119-chat-flow/`.
Usare solo archivio/export finali, non la prima compilazione superata `1ed56a3`.
Servono API + iOS, worker invariato e nessuna migrazione. **Pubblicato resta API/iOS 124, worker 122**; nessuna autorizzazione alla pubblicazione
125 ancora ricevuta. [Dettagli](releases/build-125.md). Modifiche estranee preservate.

### Build 124 — API pubblicata, TestFlight disponibile e luogo corretto

19 novembre 2026. Diagnosi in sola lettura del caso segnalato: sede creata come sola etichetta; il client
la apriva come ricerca Mappe senza un indirizzo risolto. La rettifica aveva id e indirizzo corretti,
ma la conferma richiesta dalla policy è scaduta dopo due minuti senza risposta. Non era scaduto
il promemoria; orario/preavviso corretti. La risposta del modello non spiegava il vero motivo.
L’indirizzo appreso separatamente nella scheda personale non equivaleva alla modifica del promemoria.
Durante la diagnosi nessuna modifica ai dati personali; il punto restituito da Mappe non è osservabile nei log.

Correzione: nuovo luogo subito visibile nella conferma, deadline nel client, spiegazione distinta
«conferma scaduta / modifica non applicata». Stato scaduto registrato dal DB e notificato al client;
rettifiche identiche nello stesso turno non ripetono conferme o scritture. Le etichette senza indirizzo
non aprono più destinazioni casuali in Mappe. Conferme e policy restano operative, nessun bypass.
**66 test backend** (PostgreSQL locale/RLS inclusi), **24 iOS** chiaro/scuro/Borg e caratteri grandi;
TypeScript/Biome e diff verificati. Build 124/changelog pubblicati su GitHub; sorgenti
**`35c073efa39e03cbcf07224feb463eea327cdbba`**, SHA remoto verificato prima della compilazione.
Archive/export completati da checkout pulito, 321 input iOS identici. Quattro bundle 124 Apple
Distribution verificati; APNs production e Diario privato solo nell’app. IPA **83.108.466 byte**,
SHA-256 **`1ea5afd146590c5ceaeef9e68ce8f3e4db65029618e6ac270a7bbb9211838f2f`**.
Artefatti privati ufficio `~/Library/Caches/ernie-builds/build-124-20261119-reminder-correction/`.
Pubblicazione API/iOS e correzione del luogo autorizzate esplicitamente dall’utente e completate.
API pubblicata da git al commit sopra, immagine `c22fb385…`, health/ready HTTPS OK; cinque hash di moduli
compilati identici ai file testati. Nove smoke sul runtime, con PostgreSQL/RLS e store promemoria
sintetico, passati; fixture rimosse, zero LLM/APNs reali. Backup verificato
`/srv/staging3/backups/ernie-pre-124-20261119.Qg4sDQ/`. Worker 122 (`32bec54e…`), DB, Redis e configurazioni
invariati; nessuna migrazione, schema 0055.

Stessa IPA trasferita e hash verificato sul Mac Studio, upload Apple riuscito senza errori. Build ID
**`0f2dc962-7dad-4ea0-b898-2a2bbace1e5f`**, Apple **VALID / IN_BETA_TESTING**, gruppo esistente **Interni**
verificato; note italiane salvate/rilette identiche, **908 caratteri**. Manifest privati aggiornati su
entrambi i Mac. Non ricaricare la 124; firma completata, nessuna azione sul Portachiavi necessaria.
Corretto il solo luogo del promemoria segnalato dopo backup e controllo dello stato precedente:
stesso id, un solo impegno attivo, appuntamento e preavviso invariati. Prima/dopo esclusivamente nel
backup privato, nessun dato personale in Git. UI/push reali da provare su iPhone dopo aggiornamento.
Dettagli in [build 124](releases/build-124.md). Modifiche estranee preservate.

### Build 123 — API pubblicata e disponibile su TestFlight

19 novembre 2026. Pubblicazione autorizzata dall’utente («pubblica») e completata. Verifica account/servizio
in sola lettura: luoghi distinti presentati con lo stesso titolo; risposta conservata ma segnaposto ancora
visibile. La domanda proattiva usava «qui» per una sosta storica. L’eventuale associazione personale tra
descrizione e luogo resta da confermare con l’utente: nessun accorpamento o trasferimento automatico.

Correzione: righe identificabili per data/ora, conteggio, ordinamento recente e descrizioni confermate;
questionario sulla sosta recente eleggibile, riferimento temporale esplicito e ripresa della domanda
aperta dopo riavvio. Voce inbox atomica, push generico senza dettagli del luogo e link diretto Abitudini.
Timer API ogni cinque minuti, inferenza una volta al giorno, nessuna chiamata LLM. Limiti/quiet hours e
skill rispettati; una domanda aperta e massimo una nuova domanda/notifica al giorno.

Sorgenti API/iOS GitHub **`4f3ccbe5882d0339d2531a15317b304fa5e81d66`**. 61 test backend e 38 iOS
passati, TS/Biome e rendering chiaro/scuro verificati. API pubblicata da git su staging3, immagine
`a69ca661…`, health/ready OK; nove controlli sul runtime compilato passati con fixture sintetiche poi
rimosse, zero LLM/APNs reali. Cinque moduli compilati corrispondono agli hash locali testati.
Backup verificato `/srv/staging3/backups/ernie-pre-123-20261119.Vpzgcu/`; nessuna migrazione,
schema 0055, worker 122 (`32bec54e…`), PostgreSQL, Redis, `.env` e override preservati.
APNs configurato; consegna/tocco della nuova notifica ancora da provare sull’iPhone reale.

Archivio/export completati sul Mac ufficio, Xcode 27.2, da checkout pulito con 321 input iOS confrontati.
Quattro bundle 123 Apple Distribution verificati, APNs production e Diario privato solo nell’app.
IPA **83.102.520 byte**, SHA-256 **`0f75bc1db48725188f3a40c4bc69d86056959d22bde8be543d7b4274dc1f51bf`**.
Stessa IPA trasferita e hash verificato sul Mac Studio, upload API Apple riuscito senza errori;
nessuna chiave trasferita. Apple **VALID / IN_BETA_TESTING**, gruppo esistente **Interni** con accesso
alla build verificato, nessun nuovo tester/gruppo. Build ID **`ecd64a17-edcd-41fc-a303-089f2a18bcb6`**.
Note italiane salvate e rilette identiche, 1.017 caratteri. Artefatti/manifest privati su entrambi i Mac in
`~/Library/Caches/ernie-builds/build-123-20261119-habits/`. Non ricaricare la build.
Dettagli in [build 123](releases/build-123.md). Modifiche estranee preservate.

### Raindrop OAuth — codice incluso nella 123, attivazione ancora da completare

13 novembre 2026. L’utente riferisce di avere completato il collegamento manuale e richiede login
con ritorno automatico. Nuovo pulsante «Accedi con Raindrop» tramite sessione web nativa, API autenticate
start/complete, binding al dispositivo/account, state casuale monouso con TTL Redis di 5 minuti.
Credenziali OAuth e refresh cifrati nella connessione esistente, rinnovo su uso e invalidazione su
spegnimento/scollegamento; token manuali preservati. Nessuna nuova migrazione né modifica alla libreria.

49 test backend passati, incluso Redis reale isolato, 6 iOS passati e compilazione simulatore;
TypeScript/Biome verificati. OAuth provider simulato: nessun accesso alla libreria reale durante i test.
**Codice incluso in API e build 123, accesso OAuth ancora disattivato**: verificato sul server che i due
parametri OAuth non sono configurati, quindi il pulsante resta nascosto. Serve registrare una sola app
del gestore, configurare privatamente `RAINDROP_OAUTH_CLIENT_ID` e `RAINDROP_OAUTH_CLIENT_SECRET`,
verificare che Raindrop accetti `ernie://raindrop-auth` e restituisca lo state. Token manuali preservati.
Il flusso reale sul provider non è stato verificato; non dichiararlo operativo.
Guida e prerequisiti in [Raindrop](integrations/raindrop.md#accesso-automatico--incremento-non-ancora-rilasciato).
Esempi pratici aggiunti alla guida. Il collegamento riferito dall’utente non è stato verificato dal
backend con le sue credenziali: non dichiararlo verificato. Intervento SINGLE, nessun sottoagente.

### Raindrop — chiarimento del collegamento su iPhone

13 novembre 2026. Lo screenshot dell’utente dopo il login mostra la pagina corretta «Integrazioni»;
il login del sito non collega automaticamente Ernie. Verificati codice iOS e guida ufficiale:
build 122 usa un Test token personale, non OAuth con callback. Procedura mobile esplicitata in
[Raindrop](integrations/raindrop.md#dopo-il-login-su-iphone): Per sviluppatori → Crea nuova app →
impostazioni app → Test token, poi incollarlo nel campo protetto di Ernie e premere Collega account.
Nessuna credenziale acquisita né nuova build; collegamento reale ancora da completare dall’utente.

### Build 122 — API/worker pubblicati e disponibile su TestFlight

13 novembre 2026. Skill opt-in per account, API REST ufficiali per ricerca/raccolte/note/evidenziazioni
e salvataggio di link richiesto dall’utente. Letture MCP avanzate con schemi verificati dal vivo e
allowlist di sole tre funzioni read-only; nessun tool generico di scrittura o cancellazione MCP.
Pannello iOS in Impostazioni → Raindrop e nella descrizione della skill, token personale in campo
protetto, ricerca paginata e raccolte annidate. Scollegamento distinto dallo spegnimento della skill.

Migrazione **0055** (`raindrop_connections`, FORCE RLS); token e metadati account cifrati con keyring
dedicato `RAINDROP_ENCRYPTION_KEYS`, mai in settings/LLM/log. Nessuna libreria copiata nel database.
Consolidamento e riepilogo di sessione escludono le risposte dell’assistente dal primo uso di Raindrop,
anche nei seguiti senza altre letture; restano i messaggi diretti della persona. Pubblicare **API e
worker insieme** per mantenere questo confine. Second Brain aggiornato solo su richiesta esplicita.

Verifiche: TypeScript/Biome, **289 test backend passati** (29 integrazioni non pertinenti saltate),
inclusa RLS su PostgreSQL locale dedicato, cifratura, isolamento, revoca durante lettura/collegamento,
protocollo MCP/SSE, memoria e router; **25 test iOS passati**, build simulatore 122 compilata.
Nessun accesso all’account Raindrop reale: disponibilità MCP/piano e contenuti vanno provati dopo
il collegamento. Pubblicazione API/worker autorizzata e completata il 13 novembre: checkout `35e9008`,
immagine comune `32bec54e…`, migrazione **0055** applicata dopo backup. API healthy e worker memoria/
automazioni pronti, PostgreSQL e Redis non ricreati. Keyring dedicato con copia privata di recupero
anche sul Mac ufficio, altre impostazioni e override preservati. La skill resta spenta per tutti;
zero collegamenti reali. Smoke HTTPS/codice compilato/RLS/cifratura/confine memoria passato, fixture
rimosse e nessuna chiamata al provider. Backup `/srv/staging3/backups/ernie-pre-122-20261113/`.

L’utente ha creato Apple Development e Apple Distribution validi sul Mac ufficio, senza revoche.
Archivio ed export Apple completati su Xcode 27.2 ufficio (Mac Studio offline). Sorgenti iOS GitHub
`2ca3f01ed4bba3f1b20a0ff32957d17ddfbe30d9`, 321 input verificati, quattro bundle 122 firmati
Apple Distribution, Diario privato soltanto nell’app e APNs production. IPA effettivamente caricata
83.023.606 byte, SHA-256 `0c85642f48234f05168d5b0278d5b03878784dfc7aba705ee8882096506f8fab`.
Artefatti privati ufficio `~/Library/Caches/ernie-builds/build-122-20261113-raindrop/`.
Include inoltre filtro/paginazione delle raccolte per l’agente, così omonimi e raccolte oltre la prima
pagina vengono risolti per percorso senza inviare tutta la libreria al modello.

Dopo il primo rifiuto per contratto aggiornato, l’utente ha letto e accettato personalmente la licenza.
Nuovo upload dall’archivio già firmato **riuscito il 13 novembre alle 14:19 CET**: Apple conferma
«Upload succeeded» e «Uploaded package is processing». Non caricare nuovamente la 122.
Firme/profili e 321 input ricontrollati sul pacchetto caricato; i quattro eseguibili, al netto della
firma, sono identici all’export già verificato. L’IPA preliminare aveva SHA `9e77a7e2…` e 83.023.284 byte;
la nuova esportazione per upload cambia il confezionamento/firma, non i binari compilati.
Log privato `upload-after-agreement.log`, riscontro `verify-upload.json`, confronto
`upload-binary-comparison.json` e manifest aggiornato nella cartella degli artefatti.

**Elaborazione Apple conclusa e distribuzione Interni verificata il 13 novembre 2026**.
Build ID `2d82def1-b710-47a6-a8da-48943d281a27`, versione **0.1.0 (122)**;
App Store Connect → Interni → Build mostra **«Test in corso»**, due tester del gruppo esistente.
Note italiane salvate e rilette dopo ricaricamento della pagina: **949 caratteri**.
Nessun nuovo tester o gruppo aggiunto; l’assegnazione Interni era già automatica.
Riscontro locale `/tmp/ernie122-notes-saved.png`, manifest privato aggiornato.
Resta da collegare l’account Raindrop personale e provare letture/piano reali dall’iPhone;
la skill resta inizialmente spenta e la libreria separata dal Second Brain.
Dettagli e limiti in [build 122](releases/build-122.md) e [integrazione Raindrop](integrations/raindrop.md).

### Build 121 — API pubblicata e disponibile su TestFlight

11 novembre 2026. Riscontro sul turno segnalato: una conferma alla domanda conclusiva su un avviso ancora
aperto è stata associata a un altro impegno, già completato, perché il resolver vedeva soltanto l’inizio
della lunga risposta. Ora la domanda finale del modello e il suo contesto restano nella continuazione
account/sessione. Risposte brevi e orari pertinenti la riprendono prima del chiarimento di funzione,
anche dopo riconnessione. Nuove richieste autonome e scadenza continuano a interrompere la continuazione.

Voce naturale con riferimento sintetico fisso, stessa direzione nei tre stili, ritmo medio-veloce e
volume livellato dentro e fra le frasi. Campione sintetico nel backend, nessuna registrazione dell’utente.
Input iOS con modello predisposto in anticipo, stato degli asset riusato e attivazione audio asincrona.
Nuova build necessaria per le modifiche del microfono e del ripiego vocale iOS.

106 test backend superati, inclusi PostgreSQL/Redis reali e FFmpeg. Una conferma priva di domanda valida
chiede quale richiesta riprendere; la nota delle risposte locali distingue domande e azioni concluse.
Prova con Sonnet 5.5 reale e strumenti
simulati: un avviso per la richiesta aperta, zero modifiche o duplicati dell’impegno concluso. Campione
TTS con riferimento fisso generato dal vivo e normalizzato. iOS compilato: 37 test passati; la prova di
cattura reale fallisce per l’assenza di un ingresso audio predefinito sul Mac del simulatore. Tempi reali
e Bluetooth richiedono prova su iPhone. Nessuna modifica agli impegni personali durante la diagnosi.

Include la correzione Abitudini `3788508`, ora pubblicata. Stato e dettagli in
[build 121](releases/build-121.md). Modifiche estranee alla sessione preservate.
IPA pronto sul Mac Studio in `~/Library/Caches/ernie-builds/build-121-20261111-voice/export/Ernie.ipa`,
manifest verificato. Sorgenti iOS GitHub `ab51bba39238a17e6a868e5251d4818bbbd3c906`, 318 input identici,
quattro bundle 121 firmati Apple Distribution; sorgenti backend `791c2dc`.
Pubblicazione autorizzata dall’utente e completata l’11 novembre: checkout server `e5e4874`, API healthy,
immagine `c8675a28…`. Backup `/srv/staging3/backups/ernie-pre-121-20261111/`; nessuna migrazione,
worker/Postgres/Redis non ricreati e configurazioni preservate. Smoke sul servizio compilato passato:
orari Abitudini cifrati e isolati, continuazione dopo riconnessione e conferma senza riferimento,
asset voce e FFmpeg. Fixture sintetiche rimosse, nessuna chiamata al provider durante lo smoke.
TestFlight **VALID / IN_BETA_TESTING**, gruppo **Interni**, build ID
`cf62dcbc-abce-47c7-87c8-2599911021ae`; note italiane rilette e coerenti, 1.028 caratteri.

### Abitudini — orari insegnati in chat, pubblicato con API 121

10 novembre 2026. La chat riconosce l’insegnamento esplicito di un orario. Se la persona descrive un
orario abituale e un’eccezione senza chiedere di salvarli, propone un solo passaggio di conferma, valido
anche dopo riconnessione. La continuazione usa la scelta a scadenza della sessione già esistente.
Il salvataggio avviene prima di Jev e degli strumenti di promemoria. Orario abituale ed eccezioni con
data e fuso sono registrati separatamente nello stato cifrato Abitudini. Le eccezioni valgono soltanto
nel giorno indicato e seguono la retention; il comando di cancellazione della sezione elimina anche gli
orari dichiarati. Raccolta localizzazione e invio al modello esterno non sono prerequisiti. Il percorso
locale non copia gli orari dichiarati nella memoria o nel contesto del modello.

Rilettura in chat con «Cosa hai imparato sulle mie abitudini?» o con una domanda sull’orario di una
routine riconosciuta. Il percorso copre orari espliciti di un’attività alla volta e deroghe per oggi,
domani o ieri; una frase ambigua richiede dettagli. Nessuna nuova schermata o migrazione SQL. Il
contratto HTTP aggiunge il campo `declared`, ignorato dai client iOS attuali. Dopo che il backend
scrive il nuovo campo, evitare il rollback a un writer precedente che lo scarterebbe durante una riscrittura.

Verifica locale su WebSocket e PostgreSQL isolato (116 test, TypeScript e Biome): due turni, riconnessione,
rilettura nello stesso giorno e il giorno seguente, isolamento, cifratura e zero promemoria/automazioni. Test nel repo
con dati sintetici. Pubblicazione API e verifica sul servizio completate l’11 novembre con la 121.
Nessun dato personale importato in produzione.

### Build 120 — API/worker pubblicati; elaborazione Apple conclusa

Aggiornamento 11 novembre: elaborazione Apple conclusa (`VALID`); la build corrente distribuita a Interni
è la 121. Le righe seguenti conservano la cronologia della pubblicazione del 10 novembre.

10 novembre 2026. Pubblicazione autorizzata esplicitamente dall’utente. API e worker attivi e sani,
migrazione **0054** applicata dopo backup a writer fermi; chiave Abitudini dedicata con recupero privato
anche sul Mac ufficio. Nessun consenso attivato agli account esistenti. Postgres/Redis e override invariati.
Checkout server `1e40923`, sorgenti build GitHub **62f097c17f52fef696d98e4e685b56b655336544**,
immagine `f533f499…`. Smoke HTTPS/RLS/cifratura/revoca/cancellazione passato; fixture rimosse e log privi
dei loro contenuti. Nessuna chiamata LLM nei test. 124 test backend, 46 iOS, TS/Biome e render passati.

Archivio pulito Xcode 27.2 ufficio, export Apple Xcode 27.0 Mac Studio: quattro bundle 120 firmati,
gruppo diario privato solo nell’app, 318 input iOS verificati. Artefatti e manifest sul Mac Studio:
`~/Library/Caches/ernie-builds/build-120-20261110-habits/`. Upload TestFlight avviato, disponibilità da
rileggere in Apple. iPhone del titolare verificato alla 119, non sovrascritto durante i test.
Restano elaborazione/TestFlight e prova hardware con soste reali; Apple Salute successiva.
Controllo automatico limitato avviato sul Mac Studio: leggere `release-watcher-result.json` nella cartella
della build. Il monitor ha terminato alle 16:44 CET con `processing_pending`; quando la build diventa VALID,
riprendere note italiane e assegnazione a Interni dal monitor, quindi verificare il manifest e TestFlight.
Ricontrollo 10 novembre, ore 16:55 CET: App Store Connect e API `buildUploads` confermano `PROCESSING`;
i tre file caricati risultano `COMPLETE`, senza errori o avvisi. Upload ricevuto alle 16:15:57 CET.
120 ancora assente dalle build TestFlight, ultima 119. Nessuna diagnosi ulteriore esposta da Apple.
Se ancora in elaborazione dopo 24 ore, seguire la procedura di supporto Apple descritta nella nota di rilascio.
Prova guidata rinviata alla disponibilità 120, nessuna raccolta attivata.
Dettagli e protocollo: [build 120](releases/build-120.md); limiti/costi Copilot:
[ricerca 28](research/28-habits-implementation.md). Modifiche estranee preservate.

Diagnosi Abitudini in chat (10 novembre, sola lettura): l’attivazione della skill e il consenso alla raccolta
su iPhone sono separati. La build 120 raccoglie soste e permette di descrivere i luoghi dal pannello dedicato,
ma non offre alla chat un’operazione per acquisire routine dichiarate. Il contesto AI è in sola lettura e
richiede consenso, parole chiave e un luogo confermato pertinente. Una precisazione esplicita sulle abitudini
dopo un turno promemoria è stata instradata di nuovo a `ricordami` da Jev; il resolver ha chiesto conferma
prima del turno principale, senza salvare alcuna abitudine. Correzione e regressione descritte nella sezione sopra.

### Storico Abitudini e revisore Copilot — base precedente alla build 120

10 novembre 2026. Copilot CLI aggiornato 0.0.335 → **1.0.108** e verificato con due revisioni reali
sul provider GitHub Copilot, Auto → GPT-6.1 Sol. Circa **8,32 crediti Copilot** complessivi; nessun
trasferimento di quota a Codex. Snapshot dei soli sorgenti, tool di lettura/scrittura/esecuzione e MCP
indisponibili, nessun dato privato o credenziale inviato. Riscontri riprodotti e corretti.

Prima implementazione Abitudini: skill per account spenta, consenso sul singolo dispositivo,
visite Core Location/coda cifrata, archivio backend cifrato e RLS (nuova **0054**, soltanto locale),
retention/pausa/cancellazione, luoghi confermati distinti dalle routine inferite, domande entro budget,
sezione nell'app e invito discreto in chat, contesto AI pertinente con consenso revocabile.
Ripresa offline entro lease di 24 ore usando soltanto impronte di identità account; niente chiavi API
nel registro locale. Default senza chiave backend: indisponibile, mai archiviazione in chiaro.

Revisione: invalidazione richieste al cambio account/pausa; consenso mai ereditato da un altro iPhone;
revoca localizzazione ferma anche gli invii; blocco locale persistente prima della cancellazione;
alias delle visite e retry dopo eliminazione; retention non può resuscitare dati scaduti; inferenza
ordinata e con fuso giornaliero stabile, pruning prima delle domande. Dettagli e limiti in
[ricerca 28](research/28-habits-implementation.md).

**106 test backend** in nove suite superati (21 Abitudini, PostgreSQL isolato/RLS e HTTP reali),
TypeScript/Biome/diff verdi. **9 test iOS** superati sul Mac dell'ufficio, Xcode 27.2 dopo accettazione
licenza da parte dell'utente: account/consenso/pausa concorrente, coda cifrata e contratto upload;
render chiaro/scuro a caratteri accessibili con verifica OCR e visiva. Nessun dato personale nei test.

Nessuna nuova build distribuita, nessuna migrazione/chiave/servizio modificato in produzione.
TestFlight resta **119**, API pubblicata resta **fe3a60f**. Prima del rilascio: verifica dispositivo reale
(Core Location/permessi/background/batteria), archivio riproducibile, chiave dedicata e backup,
via libera alla pubblicazione/migrazione. Apple Salute ancora non implementata.

### Correzione resolver promemoria — API pubblicata

10 novembre 2026. Diagnosi in sola lettura delle interazioni segnalate: il resolver ha riproposto
la stessa scelta di funzione tre volte. Il client inviava la sola etichetta del pulsante; mancava una
continuazione persistente della richiesta originale. Jev sceglieva la funzione corretta sotto soglia,
quindi il resolver ripeteva la domanda. Nessuna chiamata di creazione promemoria nello scambio esaminato.

Correzione backend: richiesta/scelta conservate in Redis per account e sessione, scadenza dieci minuti,
consumo atomico una volta; scelta ripresa senza un nuovo giro di chiarimenti. Un messaggio diverso o
un allegato scarta la domanda pendente; skill ricontrollata al momento della risposta. Comando esplicito
«Imposta un promemoria» al modello per testo/orario, senza elezione artificiale della funzione.
Questioner può dichiarare capability=null quando non c’è ambiguità; etichette brevi per promemoria a
argomento e indicazioni, mai descrizioni/esempi troncati. Compatibile con la build 119, nessuna migrazione.

**81 test in sei suite superati**, inclusi riconnessione e Redis reale (consumo concorrente, scadenza,
isolamento account/sessione); TypeScript e Biome verificati. Nessun modello reale o promemoria personale
modificato nei test. Pubblicazione API autorizzata ed eseguita da Git `fe3a60f`, immagine `a50890ae…`; worker e TestFlight
restano alla 119. Smoke sui moduli pubblicati con sessione/Redis reali e account sintetico: richiesta
originale conservata dopo riconnessione, scelta consumata una volta, comando esplicito senza resolver;
zero chiamate provider/creazioni promemoria, fixture rimosse. Salute HTTPS ancora cifrata e disponibile.
Backup `ernie-pre-resolver-20261110`; configurazione/worker/Postgres/Redis invariati.
Abitudini in implementazione come descritto sopra; Apple Salute successiva. Nessuna delle due attivata.

### Build 119 — Salute pubblicata e verificata

10 novembre 2026. Pubblicazione autorizzata dall'utente. **API e worker 119 attivi e sani**, immagine
f317e2d6…, sorgenti `203542a5753092c6a641e45a03f4ddb014484ef6` su GitHub. **0052/0053 applicate** dopo
backup aggiornato a writer fermi. Chiave Salute dedicata configurata, copia di recupero privata separata
anche fuori dal server; non pubblicare o trasferire la chiave nei sorgenti/log.

Inventario finale: nessun dato legacy da trasferire, 21 vault senza percorsi Salute correnti/storici.
CLI migrazione ready, zero record trasferiti e zero consensi attivati. Consultazione/importazione manuale
indipendente da AI; analisi richiede skill e consenso esplicito revocabile. Nessuna sync Obsidian o copia
nella chat principale. Backend capace di decifrare: non dichiarare E2EE. Diario separato.

**117 test backend, 48 iOS** e render chiaro/scuro/Borg/accessibility3 passati. Smoke HTTPS reale con
fixture sintetiche passato: isolamento, cifratura, export, consenso/revoca, cancellazione; fixture rimosse,
zero LLM/operazioni SSH/provider. Postgres/Redis e configurazioni precedenti invariati, solo nuova chiave
a .env. Recupero e limiti in [rilascio 119](releases/build-119.md) e [ricerca 27](research/27-health-vault-integration.md).

**119 disponibile su TestFlight Interni**, stato Apple **VALID / IN_BETA_TESTING**, Build ID
`3ad9737e-c595-4a05-bbf1-cebffe82e90a`. Note italiane rilette e identiche al changelog (927 caratteri).
IPA e manifest Mac Studio in
`~/Library/Caches/ernie-builds/build-119-20261110-health/`. Non ricaricare un duplicato.
Backup operativo `ernie-pre-119-20261110`; non riattivare vecchi writer Salute automaticamente.
Abitudini e Apple Salute non attivate. Modifiche preesistenti fuori ambito preservate.

### Ultimo rilascio effettivamente pubblicato

**124**, 19 novembre 2026: API pubblicata e sana, worker 122 invariato, schema **0055**.
TestFlight **VALID / IN_BETA_TESTING**, gruppo **Interni**, build ID `0f2dc962-7dad-4ea0-b898-2a2bbace1e5f`.
Sorgenti API/iOS `35c073e`, note italiane da 908 caratteri salvate e rilette. Rettifiche luogo/conferme più
chiare; corretto il solo luogo del promemoria autorizzato, conservando id e orari. Nessuna migrazione.

### Rilasci precedenti

**10 novembre 2026**, Codex — **API e worker 118 pubblicati e sani**, migrazione **0051**
applicata dopo backup e date esistenti invariate. Immagine `b7d5e6e8…`, sorgenti `a56ea55`; 17 moduli compilati
identici ai test. Smoke sintetico HTTPS/DB passato, zero LLM e operazioni su host gestiti; fixture rimosse.
Prova Firecrawl su due pagine pubbliche e cache passata. Postgres/Redis e configurazioni invariati.
**Build 118 disponibile su TestFlight**, gruppo **Interni**, **VALID / IN_BETA_TESTING**; Build ID
`21ea7472-c461-4a85-b530-673699a853d3`, stessa IPA firmata/verificata e hash invariato dopo upload.
Note italiane rilette e identiche al changelog, 1.529 caratteri. Pubblicazione autorizzata dall'utente.
Backup/recupero `ernie-pre-118-20261110`; ricevute e confini in [build 118](releases/build-118.md).

Rilascio precedente: **10 novembre 2026**, Codex — API **pubblicata e sana**, build **117 disponibile su TestFlight**,
gruppo **Interni**, **VALID / IN_BETA_TESTING**. Build ID `e2b157be-606b-46c2-b3fc-19a8fbbdb974`;
note italiane rilette e identiche al changelog (1.739 caratteri). Pubblicazione autorizzata esplicitamente dall’utente.

- Promemoria: Modifica solo nel menu; Sveglia/Email azionabili direttamente con icone senza label,
  colore e simbolo pieno/vuoto. Componente comune chat/raccolta, richiesta email mancante conservata,
  giorno non duplicato, aree 44 pt e VoiceOver. Verificati chiaro/scuro/Borg e caratteri grandi.
- Voce Drama **15% più veloce**, tramite `atempo=1.15` prima della normalizzazione già esistente; registro,
  prompt, modello e obiettivo di volume invariati. Modifica backend attiva anche per le build precedenti;
  nessuna doppia accelerazione iOS, ripiego locale invariato. Prova sul server: frequenza 169,91 → 170,02 Hz.
- Maximize: skill disponibile ma **spenta per account**; modello/provider/sforzo per conversazione,
  congelati nella coda. Cataloghi reali, permessi e controllo genitori, nessun fallback silenzioso.

Sorgenti finali **`6b5a9bb54f53b17c1ad28d849c563fa879d17ae5`** pubblicati e SHA remoto verificato prima
dell’archivio. 304 input iOS identici a Git, 303 ai test nativi; soltanto il changelog finale differisce,
validato separatamente. **125 test backend e 35 iOS superati**, TypeScript/Biome verdi; firme Apple Distribution
ed entitlement dei quattro bundle verificati, isolamento diario conservato. Nessuna prova su iPhone fisico.
Le prime compilazioni 117 (`6db4934` e `a17ddd1`) sono superate e non sono state caricate.

API dalla stessa revisione, immagine **`b4101522…`**, health HTTPS `ok`, container healthy, 14 moduli compilati
identici al codice testato. Solo API ricreata, worker/Postgres/Redis/configurazioni invariati; nessuna migrazione.
Smoke HTTPS sintetico: catalogo 292 modelli (quattro Anthropic), skill spenta, revoca/kill switch/guardian/scope
verificati, account e chiave temporanei eliminati; zero chiamate LLM. Account reali invariati.
Backup `ernie-pre-maximize-20261110`, recupero API `ernie-app:pre-maximize-20261110`.
[Manifest, verifiche e stato distribuzione](releases/build-117.md).

### Ricognizione delle richieste ancora aperte — 10 novembre, dopo la 117

L'utente ha autorizzato di **aggiornare la roadmap e chiudere i punti aperti**. Stato corrente e criteri di
chiusura in [IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md), R1–R10. **Build 118 pubblicata e verificata**:
ricerca web, strumenti comuni, comandi SSH, accuratezza referti e budget automazioni implementati.
Dettagli in [ricerca 25](research/25-open-features-wave1.md), verifiche e ricevute in
[build 118](releases/build-118.md). La protezione e il consenso Salute sono ora pubblicati nella 119;
Abitudini e HealthKit restano da implementare e provare su dispositivo.
Sospensioni Instagram/rete VPS conservate. API **e worker** pubblicati prima del client, migrazione 0051
applicata e verificata. La 118 è ora disponibile al gruppo TestFlight Interni.
Verifiche: **191 test backend, 42 iOS**, TypeScript/Biome verdi; database temporaneo con RLS,
render chiaro/scuro/caratteri accessibili e revisione indipendente. Sorgenti 118
**`a56ea5533247fc7dea8e0de8ea334b356de2bb88`** su GitHub, verificati prima dell'archivio Mac Studio.
306 input iOS identici a Git e ai test; quattro firme Apple Distribution/entitlement verificati,
isolamento diario conservato. IPA SHA-256 `451e6049e1086d34b508ae4003bf56782df6e5d8e52b21a21591b13e99ced423`.
Nessuna nuova raccolta sensibile o prova su iPhone fisico. Upload 118 concluso e disponibilità TestFlight verificata.

Confrontati richieste, codice, specifiche e configurazione del backend in sola lettura. Nessuna nuova
funzione sviluppata o impostazione cambiata durante la ricognizione precedente all'autorizzazione.

- **Abitudini**: specifica definita, manca la skill con visite in background, archivio cifrato, apprendimento
  dei luoghi, domande attive e contesto pertinente. La posizione occasionale già esistente non equivale allo storico.
- **Salute**: archivio dedicato cifrato, consenso revocabile, consultazione/importazione manuale ed export
  esplicito pubblicati e verificati nella 119. Migrazione completata, nessun referto legacy trovato da trasferire.
  Restano HealthKit/sincronizzazione e verifica hardware su iPhone; backend capace di decifrare, non E2EE.
- **Analisi immagini**: catalogazione visiva/OCR e ricette presenti; manca il percorso generale Jev multimodale
  più domande/analisi dell'immagine della ricerca 24.
- **Ricerca online**: pubblicati passaggi pertinenti, letture parallele limitate, copertura, freschezza e cache
  per account. Verifiche simulate e prova Firecrawl su due pagine pubbliche verdi; nessuna misura generale di latenza.
- **Strumenti e prestazioni**: task paralleli/precisazioni e `time_windows` pubblicati. Per la 118 implementati
  gli strumenti comuni mancanti nella 117: `day_snapshot`, `resolve_target`,
  `change_preview/change_apply`, `read_sources`, `check_result`. Patch/verifica limitate ai Todo esistenti;
  budget e prove versionate non sostituiscono i permessi. Il miglioramento generale non è quantificato.
- **Configurazioni**: nell'account owner con inventario SSH e chiave attiva più recente risultano 5 server,
  staging3 incluso, e 38 siti. Vultr configurato (`connected=true`, ultima verifica registrata 23 ottobre);
  nessuna credenziale Contabo registrata. Nessuna nuova prova verso i provider o i server gestiti.
  `YOUTUBE_API_KEY` assente nel container API: codice Data API predisposto, configurazione ancora mancante.
- **Sospesi per scelta dell'utente**: Instagram e modifica di rete del VPS Contabo; non riaprirli automaticamente.
- **Importazione delle nove foto ricetta**: la precedente nota operativa riportava solo conversione HEIC.
  Non trovata qui una ricevuta di importazione; stato da verificare sui contenuti, senza dichiararlo completato.

La sezione storica «Aperto» più sotto non è tutta corrente: salvataggio chat fuori dal main risolto nella 115;
paginazione Vultr presente. Comandi iOS di rimozione server/siti pronti per la 118, con revisione/snapshot
confrontati atomicamente dal backend. API da pubblicare prima del client; nessun host remoto modificato.
Budget giornaliero automazioni corretto nel fuso della singola automazione, provato su PostgreSQL.

Stato del rilascio precedente: **10 novembre 2026**, Codex — nuove schede promemoria approvate e implementate.
Essenziale in chat e nella raccolta, timeline con avviso/appuntamento espliciti; menu con annullamento
confermato, editor comune con interruttori dei canali, palette avatar e testo accessibile. **18 test nativi
verdi** in tre suite, rendering reale di 11 schede e due editor. Build **116 disponibile su TestFlight**,
gruppo **Interni**, **VALID / IN_BETA_TESTING**, Build ID `e9642d54-9cb7-4660-83fe-1a433c1a354d`.
Sorgenti `603cf6e8316db29b90f31c207b295ae8fce58fc2` pubblicati prima dell'archivio, 302 input iOS identici
a Git e ai test sul Mac Studio. Quattro firme Apple Distribution/entitlement verificati e note italiane
rilette (823 caratteri). Backend e promemoria reali invariati. [Verifiche e rilascio](releases/build-116.md).

Altre richieste e stato delle specifiche (non incluse nella 116):
- [Ricerca web, abitudini e salute](research/22-web-and-habits.md): Firecrawl funzionante, attuale taglio
  ai primi 3.000 caratteri da migliorare. Storico spostamenti nel backend personale cifrato e contesto
  pertinente consentito ai modelli esterni. Domande attive per dare significato a visite/luoghi/clienti,
  fatti osservati distinti da ipotesi. Skill **Abitudini** disattivabile: stop effettivo a raccolta, job e
  uso automatico. Revisione globale al massimo quotidiana, risposte utente consolidate nell'area interessata.
- Estensione della skill **Salute** con HealthKit e profilo personale; esiste già l'importazione referti,
  manca HealthKit. Scelto esplicitamente **consenso AI continuativo revocabile** per Salute. Migrare anche
  le copie/derivati esistenti alla cifratura prevista; note “private” non equivalgono a contenuto cifrato.
  Salute e Abitudini hanno interruttori indipendenti per account. Nessun accesso implicito al diario o agli
  archivi chat. Domande proattive in un'unica coda/budget, senza attribuire diagnosi da pattern indiretti.
- [Maximize](research/23-maximize.md): implementato per la 117, con Anthropic diretto e OpenRouter.
  Verificati dal vivo catalogo e due turni sintetici con strumento (Fable 5.2 e Sol 6.1); nessun dato personale.
  Il test del gateway precedente conferma Sonnet funzionante: SDK converte `disabled` in `between_tools`;
  ora la conversione è esplicita. Nessuna modifica del modello automatico configurato sugli account.
- [Analisi immagini](research/24-image-analysis.md): nuova skill proposta, Jev multimodale per domande
  strutturate e modello visivo per dettagli/risposte; riuso Media/ricette/Brain, niente analisi reali nuove.
  Il percorso allegati corrente passa a Jev solo i metadati; la catalogazione Media già usa un LLM visivo.

Nessuna nuova raccolta/permissione di posizione o Salute attivata, né nuove preferenze/modelli sugli account.
Abitudini/HealthKit/analisi immagini restano in specifica. Maximize è un incremento separato dalla UI promemoria.

Rilascio precedente: **9 novembre 2026**, Codex — ottimizzazione performance, compiti paralleli e uniformità UI.
**Build 115 disponibile su TestFlight**, gruppo **Interni**, Apple **VALID / IN_BETA_TESTING**;
**API pubblicata e sana**. Build ID `dcd20e25-2552-4815-9356-7c4b61c4824b`, note italiane verificate
identiche al changelog (1.179 caratteri).
Sorgenti GitHub `a2f50e5fbbfbb8430093a77c0e9becf2554386cc`, 300 input iOS verificati contro Git e test;
archivio/export riusciti sul Mac Studio, quattro firme Apple Distribution e isolamento diario verificati.
IPA pronta in `~/Library/Caches/ernie-builds/build-115-20261109-performance/export-profile-api/Ernie.ipa`.
Via libera esplicito per API/TestFlight ricevuto il 9 novembre. Upload riuscito senza errori; caricata la stessa IPA verificata.
Fino a tre sessioni nell’app, risolutore light per precisazioni/nuovi compiti, scelte nei dubbi e messaggi
in attesa conservati. Primo testo immediato, frammenti successivi raggruppati, preparazione contesto/agente
sovrapposta e salvataggi locali su coda dedicata. Scritture tool serializzate per account nel processo;
nuovo calcolo deterministico `time_windows`. Diario/Archivio chat restano separati.
Stile condiviso per pulsanti e schede in chat, ricette, Todo, promemoria, Brain e Archivio chat.
**111 test backend, 47 iOS**, TypeScript/Biome e quattro casi sintetici col modello reale verdi.
Misure iniziali: 14 turni iOS 114, primo contenuto mediano 3,48 s, p95 35,75 s: campione piccolo,
nessuna percentuale di accelerazione generale dichiarata. Piano strumenti e limiti in
[performance e concorrenza](research/21-performance-concurrency.md), stato artefatto e rilascio in
[build 115](releases/build-115.md). API dalla stessa revisione `a2f50e5`, immagine `d3d57a72…`,
health HTTPS `ok`, dodici moduli compilati verificati. Worker/Postgres/Redis e configurazioni invariati;
nessuna migrazione. Smoke HTTPS sintetico passato: precisazione/nuovo compito/domanda, autorizzazioni,
registro consumi e rimozione account di prova. Backup `ernie-pre-performance-20261109` e immagine omonima.
Modifiche preesistenti a documentazione, backup e asset non pertinenti conservate ed escluse dal commit.

Rilascio precedente: **5 novembre 2026**, Codex — implementazione della skill **Archivio chat**, autorizzata dall’utente.
Scelto il **backend** per testi e indice, isolati per account e conversazione; sostituisce l’ipotesi locale
nell’analisi sotto. Import TXT/ZIP solo testo, confronto incrementale conservativo, fonti originali e ricerca
per chat/mittente/periodo. Catalogo con titolo, descrizione modificabile, tipo, date e indice pronto.
Interrogazioni in agente dedicato senza memoria, strumenti o Brain; consenso AI esplicito, costi nel registro
ordinario. I riferimenti espliciti dalla chat principale aprono la sezione separata prima della persistenza:
scelta fra archivi quando ambiguo, solo metadati per individuare la chat. Nessun riversamento automatico nel Brain.
Unica esportazione al Brain: azione dell’utente, anteprima modificabile e conferma. Import e ricerca testuale
non usano LLM. Contesto delle risposte limitato e copertura parziale dichiarata, prove citate verificabili.
WhatsApp: numero internazionale per aprire una privata con bozza; link salvato per gruppi/canali, condivisione
manuale come alternativa. Nessun invio automatico e nessuna sincronizzazione diretta WhatsApp.
**56 test backend verdi (7 PostgreSQL reali), 23 iOS verdi; TypeScript e Biome verdi.**
Rendering nativo verificato in chiaro/scuro/Borg e caratteri accessibili. API **pubblicata e sana**, sorgenti
`5734a281ebf09e716ff453bcc68ff6f8754ccb03`, migrazione 50 sola, immagine `ae6ff1f3…`,
worker/DB/Redis invariati. Prova LLM reale e smoke HTTPS sintetici passati; fixture eliminate.
Build 114 **disponibile su TestFlight**, gruppo **Interni**, **VALID / IN_BETA_TESTING**; archivio/export,
firme dei quattro target e 297 input Git verificati sul Mac Studio. Build ID
`1bf03f8d-f095-43b5-bed4-9d97486cbf17`; note italiane rilette e conformi al changelog (899 caratteri). Dettagli e stato in
[build 114](releases/build-114.md). File preesistenti estranei conservati ed esclusi dal rilascio.

Ultima correzione backend: **1 novembre 2026**, Codex — correzione presentazione del resolver **pubblicata su staging3**.
La riga «Ho inteso» mostrava la descrizione della capacità scelta, copiando esempi dal catalogo (caldaia/Lego).
Il controllo ordinario `request` ora resta interno: niente riga né pulsante «Correggi». Le vere domande
irrisolte restano schede esplicite con pulsanti; i titoli delle capacità integrate sostituiscono le descrizioni.
La capacità è separata dalle interpretazioni semantiche, anche quando due domande hanno lo stesso «about».
Instradamento, soglie, permessi e audit delle risposte restano attivi; nessuna modifica ai luoghi o alle chat salvate.
**96 test verdi** in cinque suite, due regressioni rosse sul codice precedente, TypeScript e Biome verdi.
API sorgenti **`660de62f39e440353fa7b11a805b2dd57653128c`**, immagine
`sha256:c78b004565e0c5d2884718edcc104438cfa8d27b4e1970066d71e07ff95debbe`, health pubblico `ok`, container `healthy`.
Tre moduli compilati identici al codice testato e prova nel container senza LLM/account: capacità conservata,
significati separati e nessun blocco visibile per `request`. Ricreata soltanto l’API; worker/DB/Redis invariati.
Backup `/srv/staging3/backups/ernie-pre-resolver-presentation-20261101/checkout` e immagine
`ernie-app:pre-resolver-presentation-20261101`; configurazioni intatte, nessuna migrazione.
Solo backend: nessuna nuova build iOS, resta la 113. Stato in [presentazione resolver](releases/backend-2026-11-01-resolver-presentation.md).

Rilascio iOS precedente: **1 novembre 2026**, Codex — build **113 disponibile su TestFlight**, gruppo **Interni**.
Apple: **VALID**, **IN_BETA_TESTING**; Build ID `18e62402-c242-4585-80d9-73a80d916084`, note italiane rilette (232 caratteri).
Correzione esplicita dell’utente: `/clear` lascia l’area della chat vuota, senza testi, conferme o pulsanti
per tornare ai contenuti nascosti. Rimossi metodo di ripristino e invito nell’aiuto. Contesto, sessione,
richieste e persistenza della pulizia restano invariati. Nessun deploy backend o cancellazione lato server.
**26 test verdi in cinque suite**, compreso il controllo nativo di tutti i pixel: solo sfondo uniforme
in chiaro, Borg e con caratteri grandi. Sorgenti **`650ff4c0ae7c9837c603ca08caec93887c9f1c6f`** pubblicati
prima dell’archivio sul Mac Studio; **290 file iOS** identici al codice testato e all’export Git pulito.
Archivio/export riusciti, IPA Apple Distribution verificata su app e tre estensioni; caricata la stessa IPA
(81.139.035 byte), firma e isolamento diario conformi. Nessuna installazione diretta su iPhone.
Dettagli e stato effettivo: [build 113](releases/build-113.md).

Rilascio iOS precedente: **1 novembre 2026**, Codex — build **112 disponibile su TestFlight**, gruppo **Interni**.
Apple: **VALID**, **IN_BETA_TESTING**; Build ID `6f729ecb-4a51-424f-aa01-0fb3ae7eefde`, note italiane rilette (674 caratteri).
Comando locale `/clear`: nasconde messaggi e schede esistenti, mantenendo sessione, contesto, coda, richieste
attive e cursore replay. La visualizzazione viene ricordata per conversazione sul telefono;
«Mostra la cronologia» la ripristina. Il comando non viene inviato al server e non usa AI/token.
**26 test iOS verdi in cinque suite**, anteprime native chiaro/Borg/caratteri grandi ispezionate.
Sorgenti **`c90cacd9d7e0d6236754bc8829513005a67c6fef`**, SHA GitHub verificato prima dell’archivio sul Mac Studio;
**290 file iOS** identici al codice testato e all’export Git pulito. Archivio/export riusciti, IPA Apple Distribution
verificata su app e tre estensioni; caricata la stessa IPA (81.143.540 byte), firma e isolamento diario conformi.
Nessun deploy backend, migrazione o installazione diretta su iPhone. Stato e manifest in [build 112](releases/build-112.md).

Rilascio backend più recente: **1 novembre 2026**, Codex — risolutore comune **pubblicato su staging3**.
Preferenza esplicita: più sensibilità nel riconoscimento, accettando qualche falso positivo di analisi/domanda.
Tutte le capacità attive sono visibili a Jev; segnale operativo da 0,30, risoluzione almeno da 0,80.
Domanda sulla capacità obbligatoria nello schema LLM e opzioni vincolate agli ID attivi; risposta Jev in batch.
Dubbi residui: pulsanti nativi e stop prima dell’esecuzione; richiesta/domanda conservate prima della presentazione.
Esito «solo consiglio»: blocco effettivo di scritture ed effetti esterni, non soltanto istruzioni al modello.
**105 test verdi**, TypeScript verde, regressione rossa sul codice precedente; prova reale 5/5 richieste,
0/4 falsi positivi nel piccolo corpus e LLM→Jev positivo con schema obbligatorio. Non è una garanzia statistica.

API sorgenti **`115f8718fcbaa6dfbf10a5514ae06983bb6b9afc`**, immagine
`sha256:ea1ce1c27fbba5de5fec9a73e9d018982d662920dc8f242c98898bc9a9c8d377`.
Health pubblico `ok`, container `healthy`, nove hash di moduli/SQL identici al codice locale testato.
Applicata soltanto la migrazione **0049**, che amplia il tipo di audit; prima provata su tabella TEMP e rollback.
Ricreata la sola API; worker, Postgres e Redis non riavviati. Nessuna modifica a liste o azioni utente nei test.
Nessuna nuova build iOS: resta la 111. Backup checkout/DDL e immagine `ernie-app:pre-request-resolver-20261101`
in `/srv/staging3/backups/ernie-pre-request-resolver-20261101/`. Dettagli in
[risolutore richieste](releases/backend-2026-11-01-request-resolver.md).

**Deploy rootless:** la maschera 077 è solo per il backup. Ripristinare `umask 022` prima del checkout Git,
o eseguire il checkout come staging3: i sorgenti devono restare leggibili al builder. Un primo tentativo
aveva creato file root 0600 e falliva per esportazioni mancanti; corretti i soli 18 file tracciati coinvolti
con proprietario staging3 e permessi Git, poi compilazione riuscita. API precedente sempre sana fino al cambio.

Rilascio precedente: **1 novembre 2026**, Codex — correzione backend Todo **pubblicata su staging3**.
Indagine in sola lettura: richiesta di «programmino veloce» instradata su `ricordami`, senza candidata
né categoria Todo; il modello aveva scritto soltanto testo anche dopo «Ok», senza salvare una lista.
Correzione: esempi Todo, categoria visibile a Jev, richiamo semantico quando manca una procedura guidata,
salvataggio della proposta confermata quando i dettagli sono sufficienti, senza nuovi avvisi impliciti.
**84 test verdi**, regressione rossa sul codice precedente, TypeScript e Biome verdi.
Prova con il modello heavy configurato e archivio solo in memoria: chiarimento iniziale sulle durate,
poi `get_time`/`todo_lists`/`todo_save` dopo «Ok», scheda scheduled con quattro attività e zero avvisi.
Nessuna modifica alle liste reali né nuova build iOS: resta la **111** su TestFlight.

API da Git **`19927308891c56408605b146cb07f3f9cd78c34a`**, immagine
`sha256:51c18a1a7fb75e97d799fb60be77919d422bbc1200da599cf1758a08b221d741`.
Health pubblico `ok`, container `healthy`; tre moduli JS compilati identici ai file locali testati.
Worker immagine/avvio invariati; DB, Redis, configurazioni e migrazioni non toccati.
Backup: `/srv/staging3/backups/ernie-pre-todo-planning-20261101/checkout`, immagine
`ernie-app:pre-todo-planning-20261101`. Il campo versione del health resta quello preesistente della 106:
identificare il deploy da SHA Git e immagine. Dettagli: [Todo del 1 novembre](releases/backend-2026-11-01-todo-planning.md).
Il wrapper `docker-staging3` cambia directory quando eseguito da root: usare Compose con
`--project-directory` e percorsi assoluti a `docker-compose.yml` e override, senza modificare `.env`.

Rilascio iOS precedente: **29 ottobre 2026**, Codex sul Mac dell’ufficio — build **111 disponibile su
TestFlight**, gruppo **Interni**. Apple: **VALID**, **IN_BETA_TESTING**; note italiane rilette (765 caratteri).
`/promemoria` apre l’elenco; con testo invia una richiesta di creazione/modifica/annullamento.
`/ricordami` prepara una bozza e con testo invia al normale flusso di conversazione. Suggerimenti con esempi,
icona e accessibilità distinguono navigazione e richiesta. Nessuna chiamata diretta a tool: permessi,
chiarimenti e recupero del turno restano quelli esistenti. Le richieste possono usare AI e token.
Skill «Ricordami» controllata per account, URL e note conservati. **19 test iOS verdi in tre suite**.

Sorgenti **`7c7acb4e3fb6e212e203fccb5bde9bb90db93dcf`**, pubblicati su GitHub prima della compilazione
sul Mac Studio da export Git pulito: **290 file iOS** identici ai sorgenti e al manifest SHA-256.
Archivio Release ed export riusciti; IPA Apple Distribution verificata su app e tre estensioni alla 111,
permessi conformi e diario privato solo nell’app principale. Caricata la stessa IPA verificata,
81.133.239 byte, Build ID `b1d80a6e-45ab-4af8-97b3-de4bdd272483`.
Xcode dell’ufficio richiede la nuova licenza; test, archivio ed export eseguiti sul Mac Studio.
Nessuna chiave copiata, nessun cambiamento al Portachiavi, nessun invio o promemoria reale nei test.
Nessuna installazione diretta su iPhone, nessuna nuova prova con LLM reale.

**Backend al rilascio della 111**: nessun deploy; allora API staging3 a `f961ab0`, worker `72a027e`.
Dettagli: [build 111](releases/build-111.md); comandi iniziali in [build 110](releases/build-110.md).
Documentazione/backup modificati preesistenti e asset non tracciati restano esclusi.

### Resolver generale delle richieste — prima versione del 1 novembre

La discussione è diventata un incremento backend pubblicato: preflight comune per le richieste
potenzialmente operative, domande del modello leggero, risposta Jev, scelta fra capacità attive e domanda
alla persona quando necessaria. La preferenza dell’utente riguarda la sensibilità di rilevazione, non
l’autorizzazione alle azioni. Registrazione e metering comprendono anche la chiamata Jev interna.
Chat certa e comandi deterministici conservano i percorsi esistenti; allegati/video vengono letti prima
senza imporre una funzione dal solo nome/link. Restano i permessi per account e il modello heavy per SSH.

Da estendere dopo questa prima versione: contratto generale che verifichi gli artefatti prodotti da tutte
le skill, stato esplicito/versionato delle proposte fra dispositivi e corpus più ampio con casi misti.
La cronologia della domanda viene conservata; non è un nuovo sistema di approvazione né un tool universale
che esegue operazioni. Nessun modello può inventare fatti, preferenze o consenso per risolvere un dubbio.

### ChatArchive — fattibilità del 5 novembre (decisione backend e implementazione sopra)

**Materiale letto:** tre file Markdown nello ZIP personale `~/Desktop/ChatArchive_iOS_Codex.zip`:
`SPECIFICA_PROGETTO.md`, `PROMPT_CODEX.md`, `AGENTS.md`. ZIP SHA-256
`cb2694fab0735a5fef15e7f8037182201fe1b257bb2a3c215cba4bc9e65f44d2`.
Non contiene un’app, parser o test da migrare: contiene una specifica da adattare. I suoi comandi per creare
un progetto separato non sono stati eseguiti. Analisi SINGLE, sola lettura del prodotto; solo questo handoff
viene aggiornato secondo la regola del repository. Stato runtime/TestFlight non ricontrollato in questa analisi.

**Precisazioni dell’utente dopo l’analisi (5 novembre):**
- Importare solo messaggi di testo da TXT o dal testo contenuto nello ZIP; non acquisire, indicizzare o inviare
  immagini, video, vocali e altri allegati. Conservare nel testo eventuali segnaposto con «allegato non importato».
- Riconoscere nuova conversazione o aggiornamento di una già importata. Confrontare nome/alias, mittenti e
  sovrapposizione di sequenze; il nome non è un identificatore. Collegamento automatico solo con evidenza forte;
  incertezza: scelta chiusa fra candidate e «Nuova chat», con destinazione manuale sempre disponibile.
- Import incrementale: preservare originali e ripetizioni reali, mostrare messaggi nuovi/già presenti/anomalie;
  export identico non aggiunge dati né richiede nuove elaborazioni. Non cancellare messaggi assenti dal nuovo export.
- Libreria dedicata simile a Ricette: ricerca, categorie/tag facoltativi, chat dirette/gruppi, partecipanti,
  intervallo effettivamente disponibile, ultimo import e stato dell’archivio. Aprendo una scheda si seleziona
  esplicitamente il corpus interrogabile; le domande successive e quelle vocali conservano tale ambito.
- RAG per archivio: recupero messaggi per contenuto/data/mittente, contesto vicino e generazione con fonti
  cliccabili. Ricerca testuale con contesto è già una forma di retrieval per AI; indice vettoriale non obbligatorio.
  Eventuali embeddings si aggiungono con limiti/costi e regole di invio espliciti, non come effetto del solo import.
- Tre date/stati separati: (1) ultimo import effettuato, anche se identico; (2) data dell’ultimo messaggio disponibile;
  (3) revisione/data dell’indice realmente pronto. Quest’ultima non va confusa con la data di una sintesi salvata.
  Il sistema espone «Pronto», «Aggiornamento in corso» o errore e non dichiara aggiornato un indice incompleto.
  Durante ricostruzione servire soltanto una revisione coerente, con limite della copertura esplicito.
- Aggiornare l’indice solo per dati nuovi/modificati e invalidare le sintesi interessate; non rielaborare tutta
  la chat a ogni domanda. Un nuovo messaggio può correggere una decisione lontana: recuperare anche le fonti
  precedenti rilevanti. AI su richiesta, eventuale sintesi automatica resta opt-in separato.
- Nei gruppi estrarre i mittenti presenti, conteggi, prima/ultima presenza e alias; mantenere provenienza.
  «Partecipanti osservati nell’archivio» non equivale alla lista attuale dei membri del gruppo.
  Nomi modificati o omonimi non si fondono sulla sola etichetta. Collegamento a Contatti/Famiglia/Brain solo
  se identificabile o confermato dalla persona; nessuna equivalenza globale fra «Marco» in due gruppi.
- Query tipiche: «Che cosa ha scritto Marco sulla gita?», «L’orario è stato confermato?», «Cosa è cambiato
  nell’ultimo aggiornamento?». Risposta con data/mittente/estratto e distinzione proposta/conferma/modifica.
- Requisiti registrati, sviluppo non ancora richiesto. Resta da scegliere archivio sul telefono oppure backend;
  la parola RAG non risolve da sola tale decisione. Nessuna implementazione, build, test o deploy in questa precisazione.

**Esito:** tecnicamente fattibile e conveniente come modulo/skill con schermata propria. Riusare involucro
Ernie (account, palette, condivisione, comandi, AI, voce e spese), mantenendo parser/storage/retrieval indipendenti
da SwiftUI e backend per consentire in futuro anche un’app separata. Resta una funzione sostanziale, non basta
una skill in Markdown. Il target della nuova funzione seguirebbe quello di Ernie (iOS 26 nel checkout), anziché
creare un secondo target minimo iOS 17 come nella specifica originale.

**Verificato nel codice:**
- `ErnieShare/ShareViewController.swift`: PDF/immagini/link/testo; un URL file non PDF è rifiutato. ZIP non gestito.
- `Shared/ShareInbox.swift`: coda App Group già disponibile; l’estensione deve solo ricevere un nuovo job archivio.
- `ErnieShare/ShareModel.swift`: il testo condiviso è oggi spedito al Brain. Gli export vanno intercettati prima
  di quel percorso; tipi file e testo/file generico vanno verificati su WhatsApp reale, con fallback da File.
- `Documents/DocumentReader.swift`: TXT diviso in pseudo-pagine, normalizzato e classificato come PDF;
  `packages/documents/src/repository.ts` lo persiste sul backend. Non è un archivio raw di messaggi locale.
- `apps/api/src/private-diary.ts` e route: precedente utile per elaborazione separata con consenso,
  senza strumenti né memoria del turno; non riusare l’endpoint del diario o le sue chiavi per le chat.
- `Chat/ConversationStore.swift`: precedente di apertura locale prima di persistere/inviare il testo (diario).
  Il normale flusso WS aggiunge contesti generali e avvia `memories.afterTurn`: non è il percorso adatto agli export.
- `packages/documents/src/citations.ts`: pattern riusabile, ma oggi verifica pagine recuperate; per le chat
  servono archivio/import/ID messaggio. Esistenza di un ID non dimostra che la frase AI sia supportata.
- `Brain/BrainResources.swift` e `packages/brain/src/resources.ts`: riferimenti tipizzati solo a ricette/media;
  aggiungere una destinazione archivio richiede lavoro, non basta salvare un link.
- Voce iOS/Drama e registro token/costi già esistenti. Per lettura locale gratuita usare AVSpeechSynthesizer;
  pausa/velocità e player della sezione da completare senza interferire con la risposta vocale della chat.

**Architettura proposta:** archivio locale separato per account e conversationID, con originali/import,
message/occurrence, indice FTS e conoscenza derivata dotata di fonti/stato/versione. Import, ricerca, selezione
fonti e deduplica deterministici fuori dal main; LLM per interpretazione della domanda, sintesi e proposte.
Jev può aiutare a scegliere l’archivio se ambiguo; non decide che due messaggi sono uguali né conferma fatti.
Chiavi modello restano sul backend; estratti passano transitoriamente al backend/provider dopo consenso:
locale non significa AI sul dispositivo. Nuovo endpoint senza contenuti nei log/sessioni/memorie, con
limiti, timeout, revoca/annullamento e metering di soli metadati. Risposta mostrata e salvata nella sezione.
I testi importati sono dati non fidati; analizzatore senza strumenti di scrittura/invio. Todo/promemoria
si creano soltanto da una distinta azione esplicita dell’utente, con i controlli ordinari di Ernie.

**Compromesso da scegliere:** locale preserva offline e invio selettivo, ma il server non può leggere un DB
che risiede sul telefono. Nel primo incremento apertura dalla chat/comando `/archivio`, poi analisi nel modulo
nativo mentre l’app può accedere ai dati. Il dialogo generico con recupero locale automatico richiederebbe
un nuovo ponte client/server per richieste di fonti, non già disponibile. Backend PostgreSQL con RLS e filtro
archivio consentirebbe più dispositivi e analisi autonome; cambierebbe la premessa locale della specifica
e richiederebbe una scelta esplicita. Non costruire subito due archivi master con sincronizzazione.

**Second Brain:** prevedere una voce Archivi nella UI e collegamenti scelti a persone/progetti; i messaggi
restano nel modulo. Per la modalità locale, anche l’indice può restare locale; metadati sul server sono
un’opzione da autorizzare, non necessari al primo import. Solo singoli fatti/sintesi scelti possono essere
pubblicati nel Brain generale; diventano dati sul backend e vanno mostrati come tali. Conservare provenienza,
limiti temporali e stato, senza promuovere la parola di un partecipante a fatto certo sull’utente.
Nessuna inclusione automatica negli snapshot o nel consolidamento heartbeat; rimozione dei collegamenti
quando si cancella un archivio, e semantica distinta per eventuali note già pubblicate volontariamente.

**Sviluppo ordinato, non avviato:**
1. Import TXT/ZIP da File, preview e destinazione, parser, transazioni SQLite, deduplica sequenziale e report.
   Reimport identico 0 nuovi, 100+15=115, ripetizioni vere conservate e chat omonime separate. ZIP con limiti
   di espansione/numero file/percorso, righe non lette conservate e segnalate, raw originale intatto.
2. Sezione con ricerca e filtri temporali offline, fonti apribili e Share Extension con job dedicato.
   Coda temporanea, DB/WAL/SHM e backup devono rispettare protezione dati e proprietà dell’account anche
   dopo logout/cambio account; test su dispositivo del formato realmente passato da WhatsApp.
3. Endpoint AI isolato, consenso, domande rapide, output con fonti validate, copertura e revisioni.
   Identificativi validi non bastano: distinguere proposta/conferma/superamento con testo e ordine delle fonti.
   Sintesi per blocchi entro budget; se il periodo non è coperto integralmente dichiarare la parzialità.
   Cache per archivio/intervallo/versione import, elaborazione del delta con recupero anche delle decisioni
   precedenti interessate. AI su richiesta; eventuale aggiornamento post-import solo come opt-in con costi chiari.
4. Voce, collegamenti Brain e creazione esplicita di Todo/reminder; cancellazione di messaggi, indici,
   derivati e temporanei. Per cancellazione fisica e copie di backup definire una policy, senza promettere
   cancellazione retroattiva da tutti i provider. Valutare esportazione/ripristino protetto per evitare
   che «locale» diventi perdita dei dati cambiando telefono. Face ID opzionale, distinto dalla cifratura DB.

**Limiti:** nessun export WhatsApp reale fornito, nessuna fixture, benchmark o prova iPhone eseguita;
parser e deduplica non ancora dimostrati. Senza ID immutabili il matching può essere ambiguo: revisione manuale,
nessuna promessa di sincronizzazione perfetta e nessuna cancellazione per assenza nel nuovo export.
Nessuna stima numerica di tempi/costi API senza misurare volume, formato e modello sul caso reale.
L’integrazione risparmia infrastruttura e interfacce comuni; il nucleo archivio rimane da sviluppare.

**Fonti primarie consultate il 5 novembre:**
- WhatsApp export iOS: https://faq.whatsapp.com/1180414079177245/?cms_platform=iphone&locale=en_US
  (export manuale ZIP, messaggi view-once esclusi, export distinto dal backup; nessun limite numerico assunto).
- Apple Share Extension: https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Share.html
  (contenuti passati tramite extensionContext e fine del lavoro prima della possibile terminazione).
- GRDB Full Text Search: https://github.com/groue/GRDB.swift/blob/master/Documentation/FullTextSearch.md
  (SQLite/FTS5 disponibile come opzione; verificare configurazione/build effettiva nell’implementazione).

### Firma e distribuzione senza sbloccare il Mac Studio

**Risolto il blocco per la 107.** La firma Development dell’ufficio ora rifiuta la chiave, ma l’export API
usa la firma gestita da Apple, come nella 106. Compilare senza firma; su una copia dell’archivio usare
`apps/ios/scripts/prepare-cloud-signing.py --profiles-from <archivio precedente valido>` per conservare
profili e permessi. Il prefisso può differire dal Team ID (notifiche legacy): lo script lo risolve per target.
Esportare prima su disco, verificare firma/entitlement e isolamento del diario nell’IPA, poi caricarla con
altool e API Apple. Lo script non produce da solo un pacchetto installabile; non caricare gli intermedi.
Nessuna chiave privata di firma trasferita e nessuna protezione del Portachiavi cambiata. Credenziale API
temporanea rimossa. Interni riceve automaticamente tutte le build: attendere lo stato effettivo, senza
forzare un’associazione manuale via API (rifiutata per questo gruppo).

**Per la 107:** 88 test verdi in 11 suite; sette WAV riproducibili; IPA verificata su app e tre estensioni alla 107.
Evidenze e manifest: `~/Library/Caches/ernie-builds/build-107-20261027-sounds/` sul Mac dell’ufficio.
Restano da provare i suoni sul dispositivo fisico (altoparlante/cuffie e silenzioso). Nessuna installazione
diretta sui telefoni in questa sessione. La precedente 106 resta documentata in [build 106](releases/build-106.md).

### Analisi Cindy — 27 ottobre, nessuna implementazione

Analisi statica del repository `makecindy/cindy`, snapshot
`7be4c57d7bdbed3e115685a5fb1aba61772497c7`: README, memoria, apprendimento notturno, scheduler,
scoperta plugin, componenti delle risposte e setup. Il backend cloud non è incluso in quel repository.
Idee proposte: strumenti scoperti su richiesta; registro degli apprendimenti con fonti/ambito/annullamento;
procedure candidate prima di renderle riutilizzabili; piccole schede per chiarire orari e conflitti;
collegamento di servizi con ripresa dell'intento originale; stato delle operazioni più uniforme.
Ernie ha già snapshot selettivi, preferenze esplicite/inferite, controlli prima del modello, deduplica delle
automazioni, schede native e revisione Brain limitata a 24 ore: estendere queste basi, senza ricostruirle.
Conservare il limite giornaliero, il consolidamento locale dopo un'aggiunta e l'esclusione del diario privato.
Priorità suggerita: chiarimenti interattivi, strumenti su richiesta (misurando token e latenza), poi registro
apprendimenti e procedure versionate. Nodo Mac e multiagenti in seconda fase. Prestazioni/integrazioni Cindy
non provate: nessuna installazione, esecuzione del progetto o modifica applicativa. Nessuna nuova build/deploy.

### Analisi Agent-Reach — 27 ottobre, nessuna integrazione

Analisi statica di `Panniantong/Agent-Reach`, snapshot `14c213405669414492bda0f8d52cc6531d062c45`
(v1.6.0, MIT). Interessanti: contratto JSON comune con fonte/backend/tentativi, fallback classificati,
pausa dei backend guasti e diagnostica per canale; ricerca YouTube e sottotitoli come percorso economico.
Il canale YouTube usa yt-dlp per metadati/search/subtitle; l'ASR scarica audio, usa ffmpeg e richiede Groq
oppure OpenAI diretto, senza supporto OpenRouter nel codice esaminato. Non è una soluzione a costo zero
universale né evita la gestione media sul server quando serve ASR.
Instagram è sperimentale, con browser/login: azioni search utenti, profile e posts recenti, nessuna azione
specifica Reel-URL → trascrizione. Non risolve da solo le scritte nei fotogrammi.
Ernie ha già metadati e analisi visiva YouTube via OpenRouter/Google AI Studio senza download locale:
valutare sottotitoli come alternativa per riassunti, conservando visione per ricette con dati sullo schermo.
Riuso selettivo da provare sul VPS con limiti di durata/costo e isolamento degli account; browser/cookie non
vanno condivisi fra utenti Ernie. Nessuna installazione, accesso account, servizio aggiunto, build o deploy.

### Implementazione selettiva Agent-Reach — 27 ottobre, build 108

Autorizzata dall’utente dopo l’analisi. Contratto di provenienza YouTube; tentativo di sottotitoli pubblici
solo per riassunti espliciti, fallback visivo e pausa per account; diagnostica GET `/v1/content-readers`
con esiti Redis a scadenza 24h, schermata iOS in Diagnostica. Ricette e immagini conservano il video.
Nessun nuovo provider, cookie, audio scaricato o integrazione Instagram. 101 test backend e TypeScript verdi;
23 test iOS verdi in tre suite; API pubblicata, 108 disponibile su TestFlight/Interni. I tre link pubblici provati non hanno dato sottotitoli utilizzabili:
il risparmio reale resta da misurare. Dettagli e limiti in [build 108](releases/build-108.md).

### Schede messaggi in famiglia — 27 ottobre, build 109

Destinatario, urgenza, ora, testo e conferma riuniti nella stessa superficie. Palette dell’orso e testo grande,
nessun bordo rosso spesso; stati distinti fra invio e lettura confermata. Azioni ricevuti da 44 pt, verticali
con Dynamic Type accessibile. Stesse API e schermata di conferma; il risultato del tool richiede al modello
un riscontro breve senza presumere audio/consegna. 27 test iOS e 10 backend verdi; nessun invio reale di prova.
API pubblicata e 109 disponibile in TestFlight/Interni: [build 109](releases/build-109.md).

### Comandi rapidi — 28 ottobre, build 110

Menu locale con `/`, filtro durante la digitazione, `/messaggio` e testo facoltativo per preparare il
compositore Famiglia. Altri comandi aprono sezioni; `/aiuto` li elenca. Skill attive controllate per account;
errori locali senza perdere bozza o allegati; nessun invio automatico e nessun modello coinvolto.
Intervento solo iOS; backend invariato. 110 disponibile su TestFlight/Interni. Dettagli e verifiche: [build 110](releases/build-110.md).

### Richieste rapide sui promemoria — 29 ottobre, build 111

`/ricordami` con cosa/quando e `/promemoria` con testo usano il flusso di conversazione esistente per
creare, modificare o annullare impegni; senza testo `/promemoria` conserva l’elenco locale.
Esempi nel menu, skill per account, testo/URL/note integri; navigazione locale distinta dalle richieste
che possono usare token. 19 test iOS verdi; 111 verificata su TestFlight/Interni: [build 111](releases/build-111.md).

## Prima di iniziare

1. `git fetch && git status`: lavora sempre sopra `origin/main` aggiornato, senza force push. Le modifiche locali
   estranee non si scartano e non si includono alla cieca.
2. Leggi questo file e l'ultima nota in `docs/releases/`.
3. Prima di compilare o installare l'app confronta: numero dell'ultima build su TestFlight, `Changelog.json` locale e
   build installata sul telefono (`xcrun devicectl device info apps --device <udid> --bundle-id com.websdbm.ernie`).
   Non installare mai una build più vecchia di quella presente.
4. Gli agenti in worktree lavorano in `.claude/worktrees`: la cartella è esclusa da Biome e non va nei commit.

## Stato attuale

| Cosa | Stato |
|---|---|
| App su TestFlight | build **124**, verificata il 19 nov: **VALID / IN_BETA_TESTING**, gruppo Interni; sorgenti iOS `35c073e`, note italiane rilette |
| iPhone di Giorgio (ad hoc, account figlio) | build **105** (25 ott, verificata). UDID `00008110-001139321E6B801E`; installazione via Wi-Fi con `apps/ios/scripts/adhoc.sh` quando è nel Wi-Fi di casa e sbloccato. Al prossimo collegamento installare l'ultima build disponibile |
| Server staging3 (`/srv/staging3/projects/ernie`) | API **124**, checkout `35c073e`, immagine `c22fb385…`; worker **122** invariato (`32bec54e…`). API healthy/ready, schema 0055, backup pre-124 verificato. Evitare rollback a writer che scartano `declared` di Abitudini o precedenti alla cifratura Salute |
| Migrazioni | fino alla **0055**, applicate e verificate; nessuna nuova migrazione nella 124. Keyring dedicati preservati; il rilascio non modifica skill o consensi degli utenti |
| Protocollo | v1.**10** (`user.steer` / `assistant.steer`), pubblicato e provato dal vivo |

### Server

Si pubblica **da git**: copia di sicurezza della cartella, `git fetch` + `git reset --hard <commit pubblicato>`
(come root, con `safe.directory`), rimozione di eventuali `._*`, poi come utente staging3
`docker compose build api worker` e `up -d migrate api worker` (migrate applica le migrazioni nuove). Niente copie a
mano. `docker-compose.override.yml` e `.env` esistono solo sul server e non vanno toccati. Pubblicazione in produzione
e scritture sul database di produzione richiedono il via libera esplicito dell'utente. L'API non risponde su
`127.0.0.1:3000` dall'host: verificare da `https://ernie.staging3.eklettica.it/health`.

Usare `umask 022` durante il checkout Git: Docker rootless deve poter leggere i sorgenti. La directory
dei backup resta invece privata. Non estendere permessi a `.env` o override; verificare separatamente i loro
hash. In script passati a SSH via stdin, eseguire `compose run ... < /dev/null` perché il comando interattivo
non consumi il resto dello script. Controllare migrazione, attivazione e runtime come passi distinti.

Copie di sicurezza del 25 ott: `/srv/staging3/backups/ernie-pre-git-sync-20261025/`, immagine `ernie-app:pre-104`.

## Diagnostica dell'app

- **Rapporti di iOS (MetricKit)**: dalla build 63 l'app manda crash, blocchi e chiusure al primo avvio successivo
  (`POST /v1/diagnostics` → tabella `client_diagnostics`). Lettura:
  `SELECT user_id, app_version, kind, period_end, payload FROM client_diagnostics ORDER BY period_end DESC;`
  Per tradurre `Ernie+offset`: `atos -o <archivio>.xcarchive/dSYMs/Ernie.app.dSYM/Contents/Resources/DWARF/Ernie -arch arm64 -l 0x100000000 0x1<offset in esadecimale>` con l'archivio della stessa build.
- **Crash dal telefono collegato**: `xcrun devicectl device info files --device <udid> --domain-type systemCrashLogs`
  e `xcrun devicectl device copy from … --source Retired/<file>.ips`.
- **API in locale con il modello vero**, senza toccare la produzione: Postgres temporaneo
  (`initdb -E UTF8 --locale=C`) e Redis, migrazioni, poi
  `node --import tsx --conditions=development apps/api/src/cli/init-storage.ts` (tabelle di Mastra) e
  `apps/api/src/index.ts` con le chiavi del `.env` locale e `DATABASE_URL` sul ruolo `ernie_app` (il superutente
  scavalca la RLS e falsa i test).

## Fatto il 25 ottobre (build 104 e 105)

Revisione generale delle build 64–103 da sei revisori in parallelo, poi correzioni. Dettagli in
[build-104](releases/build-104.md) e [build-105](releases/build-105.md).

- **Crash**: conferma di lettura degli urgenti (AppDelegate), dettatura del diario, prova vocale in Diagnostica.
- **Diario**: testo privato che finiva in chat; ripristino che sostituiva un diario integro; apertura senza rete;
  eliminazione di pagina e diario; Writing Tools spenti; lettura, decifratura e scritture fuori dal main.
- **Prestazioni iOS**: storico del pannello con indice letto in background, foto ridotte con `CGImageSource` fuori dal
  main, rapporti MetricKit passati serializzati in background, copia dei widget legata all'account,
  `LegacyTranscriber` sotto lock.
- **Server**: YouTube (tempo oltre 40 caratteri; rifiuto con durata sconosciuta o video non pubblico), Todo e cambio
  dell'ora, segreti nell'output SSH, scope chat su speech/usage/performance, diario 503, replay WebSocket, luoghi
  delle foto con titolo neutro e rimossi quando orfani, coda delle risorse Brain senza transazione lunga e con
  tentativi (0047), un solo livello di retry verso i modelli (`maxRetries: 0`), coda `turn-memory` a scadenza,
  budget del gateway nel giorno di Roma, sintesi vocale non addebitata se non parte, PATCH delle preferenze,
  prestazioni, recupero dei promemoria Todo con attesa (0048), conferma di `reminder_create` leggibile, JPEG con più
  SOF, costo della revisione Brain registrato anche in errore.
- **SSH**: rete Tailscale `100.64.0.0/10` solo al titolare, blocklist completata, timeout DNS, limite di frequenza su
  sonde e diagnosi, porte 22 e 1024–65535; revoca, scollegamento e rifiuto anche a skill spenta; rotte di
  cancellazione `DELETE /v1/ssh/servers/:id` e `/v1/ssh/sites/:id`; esito non perso vicino alla scadenza;
  `--allow-root`; istanze del provider lette fuori dal lock; piani invalidati solo quando cambia il permesso SSH.
- **Funzioni nuove (105)**: precisazione scritta o detta mentre Ernie risponde, che entra nel turno al passo
  successivo senza fermarlo (`prepareStep` di Mastra, `packages/agent-core/src/turn.ts`; `onUserSteer` in
  `apps/api/src/ws/connection.ts`); se il turno non ha più passi il server risponde `late` e l'app la manda come
  messaggio nuovo a turno finito. Tocco lungo sui propri messaggi: «Rimanda», «Modifica e rimanda», «Copia».

### Decisioni dell'utente (25 ott)

- **SSH**: la skill resta disponibile a tutti, ma ognuno la usa **solo con i propri accessi**: server, chiavi e
  provider sono per utente (RLS) e nessuno vede quelli degli altri. La rete Tailscale di casa è solo del titolare.
- **Documenti scansionati**: fanno parte del Second Brain come le altre note (non riservati). L'unica parte riservata è
  il **diario personale**, che è una skill separata e cifrata sul telefono.
- Precisazioni durante la risposta: «entra senza fermare».

## Aperto

1. *Salvataggio della chat sul main*: `ConversationStore.persist` → `TranscriptStore.save` codifica e scrive l'intera
   conversazione sul main a ogni aggiornamento. Spostarlo in una coda serializzata richiede di adeguare i test che
   rileggono subito il file. Guardare i rapporti MetricKit della 105: se i blocchi da watchdog (0x8BADF00D) restano,
   è il primo candidato.
2. *Todo, doppio aggiornamento*: ogni salvataggio dalla chat produce la scheda del tool e un evento da
   `todo-reminders` `onChanged` (che serve agli altri dispositivi), quindi sul telefono `TodoStore.apply` e
   `reminders.refresh` girano due volte. Correzione: escludere la connessione d'origine o deduplicare per lista e
   revisione nell'app.
3. *Todo con Redis giù*: il salvataggio risponde errore anche se la lista è salvata; voluto e coperto da test
   (riprovare lo stesso salvataggio riallinea); valutare se dire «salvata, promemoria in sospeso».
4. *Foto*: i luoghi creati prima della 105 hanno ancora il titolo con le coordinate (esclusi dal revisore e rimossi
   quando orfani); rinominarli richiede una migrazione del vault.
5. *SSH*: l'app non ha ancora i pulsanti per le nuove rotte di cancellazione di server e siti; un server salvato su una
   porta sotto 1024 diversa dalla 22 va spostato; limite di frequenza in memoria per istanza; paginazione Vultr;
   sonde HTTP di `site-probe.ts` non riviste.
6. *Spese delle automazioni*: il tetto in `packages/automations/src/repository.ts` usa ancora il giorno UTC.
7. *Diario dopo l'uscita dall'account*: file e chiave restano (si eliminano da «Elimina diario…»); decidere se
   l'uscita debba chiederlo. Tastiere di terze parti sui campi del diario si possono escludere solo per tutta l'app.
8. *WebSocket*: nessun tetto alle connessioni sospese per utente (`ws/plugin.ts`).
9. *Test iOS*: `avvioRealeMicrofonoRiceveBufferEFermaSenzaCrash` aspetta il permesso del microfono su un simulatore
   nuovo (escluderlo con `-skip-testing`); `TerminalChatTests.focusProgrammaticoECambioSkinNellaBarraCompleta` a volte
   fallisce nella suite completa e da solo passa. Sul Mac Studio usare il simulatore «Ernie prova»: «iPhone 17» è
   usato da un'altra sessione.

10. *YouTube dal server*: la pagina del video arriva spesso col controllo anti-bot (IP di Contabo), senza durata.
   Gli Short si analizzano comunque (massimo 3 minuti), i video normali solo quando la pagina è leggibile; altrimenti
   rifiuto «non riesco a leggere la durata». Soluzione stabile: YouTube Data API v3 (`videos.list`
   `contentDetails,status`) con una chiave dedicata, da decidere con l'utente.

## Decisioni in sospeso per l'utente

- YouTube Data API per la durata dei video normali (voce 10 di «Aperto»).
- DNS di riserva sul server (Cloudflare/Quad9 accanto a quelli di Contabo): il 16 ott un guasto DNS di pochi secondi ha
  fatto fallire un turno.

## Registro delle sessioni

- **27 ott 2026 (mattina) — Mac Studio (Claude Code)**: pannello laterale con Spesa e Attività separate e righe
  compatte, giornate passate archiviate (`TodoTime.isArchived`, solo nell'app), unite alla build 106 preparata dal
  Mac dell'ufficio. Server pubblicato a `72a027e` (correzione spesa + parte server degli appuntamenti del 26 ott).
  106 non ancora su TestFlight.
- **27 ott 2026 — Mac Studio (Claude Code)**: spesa, «Aggiungi alla lista di cose da comprare una confezione di porridge»
  aggiungeva la voce «alla» alla Spesa dopo una domanda inutile; corretto il parser (`5abd040`, solo server, da
  pubblicare con il via libera dell'utente). YouTube Data API facoltativa (`46c36a2`, `YOUTUBE_API_KEY`): chiave da
  creare nella console Google (serve che l'utente confermi la password dell'account) e da mettere nel `.env` del server.
- **25 ott 2026 (sera) — Mac Studio (Claude Code + tre agenti in worktree)**: precisazioni durante la risposta e
  messaggi riusabili (protocollo v1.10), provati con il modello vero su API locale (precisazione entrata dopo
  `web_search`, risposta adeguata); chiusura delle voci aperte su SSH, backend, prestazioni e diario dell'app; 944 test
  del server verdi con integrazione su Postgres e Redis reali; build 105 preparata.
- **25 ott 2026 — Mac Studio (Claude Code)**: revisione generale delle build 64–103, build 104, server riallineato a
  git, questo file e la regola dell'handoff in AGENTS.md.
- **16–24 ott 2026 — Mac dell'ufficio**: build 64–103 (widget con scorciatoie, Automazioni, ErnieTRIX, indice del
  Second Brain, Todo con timeline, SSH, media e ricette, consumi, diario personale cifrato). Dettagli nelle note di
  `docs/releases/`.
- **16 ott 2026 — Mac Studio**: stile e lessico, discesa da heavy, memoria (schema dell'estrazione), backup notturno,
  diagnostica MetricKit (build 62–63).
