import {
  type CompanionAgent,
  createCompanionAgent,
  type Memory,
  SessionAgentCache,
} from '@ernie/agent-core';
import {
  buildMemorySnapshot,
  type LexiconStore,
  type MemoryRepository,
  type ProfileStore,
  renderProfile,
} from '@ernie/memory';
import {
  eligibleForSSH,
  type ModelCatalog,
  type ModelGateway,
  type ModelSelection,
  ModelSelectionError,
  selectionProfile,
} from '@ernie/model-gateway';
import type { Logger } from '@ernie/observability';
import {
  disabledToolIds,
  enabledSkillIds,
  type LearnedSkillRepository,
  type Skill,
  SkillRegistry,
} from '@ernie/skills';
import { assembleSoul, lexiconNote, type SoulRepository, styleNote } from '@ernie/soul';
import {
  buildSessionTools,
  type ExecutorDeps,
  type ToolContextRef,
  type ToolRegistry,
} from '@ernie/tools';
import type { AuthContext } from './auth.js';
import type { SessionRecord } from './sessions/store.js';

export interface CompanionFactoryDeps {
  readonly gateway: ModelGateway | null;
  readonly modelCatalog?: { get(): Promise<ModelCatalog> };
  readonly memory: Memory;
  readonly souls: SoulRepository;
  readonly logger: Logger;
  readonly cache?: SessionAgentCache;
  readonly memories?: MemoryRepository;
  /** Scheda anagrafica: in cima al prefisso, prevale sulle memorie (richiesta dell'utente, 13 ott 2026). */
  readonly profiles?: ProfileStore;
  /** Parole imparate dall'utente, riusate quando calzano (16 ott 2026). */
  readonly lexicon?: Pick<LexiconStore, 'listActive' | 'learningEnabled'>;
  readonly snapshotMaxChars?: number;
  /** Compattazione dei risultati vecchi dei tool nel prompt (M9 A1); `false` la disattiva. */
  readonly compaction?: { readonly minChars: number; readonly historyBudgetChars: number } | false;
  /** Riassunto della conversazione (ricerca 11 C1), letto a ogni turno dal processore dell'agente. */
  readonly sessionSummary?: (
    userId: string,
    sessionId: string,
  ) => Promise<{ text: string; coveredUntil: Date } | null>;
  readonly tools?: {
    readonly registry: ToolRegistry;
    readonly executor: ExecutorDeps;
    readonly categories: readonly string[];
    readonly core: readonly string[];
  };
  readonly skills?: {
    readonly builtin: readonly Skill[];
    readonly learned: LearnedSkillRepository;
  };
  /**
   * Impostazioni correnti dell'utente (users.settings). L'`AuthContext` di una connessione WS porta la foto
   * delle impostazioni al momento dell'accesso: gli interruttori delle skill cambiano a metà conversazione,
   * quindi registry e tool si basano su questo caricamento (cache 5 minuti, azzerata da `invalidateUser`).
   */
  readonly loadSettings?: (userId: string) => Promise<Readonly<Record<string, unknown>>>;
  /** Famiglia: persone collegate con etichetta, così l'agente sa chi è «Giorgio» e come mandargli un promemoria. */
  readonly family?: {
    list(userId: string): Promise<readonly { label: string; relation: string }[]>;
  };
}

/**
 * Un agente per sessione, costruito una volta: Soul (core dell'utente + context della sessione + policy),
 * snapshot della memoria, set di tool dal registry, classe di modello della sessione, memoria conversazionale.
 * Da qui in avanti il prefisso non cambia; il contesto dei tool cambia per turno tramite `setToolContext`.
 */
export function createCompanionFactory(deps: CompanionFactoryDeps) {
  const cache = deps.cache ?? new SessionAgentCache();
  const toolContexts = new Map<string, ToolContextRef>();
  const skillCache = new Map<string, { registry: SkillRegistry; at: number }>();
  const settingsCache = new Map<
    string,
    { settings: Readonly<Record<string, unknown>>; at: number }
  >();
  const modelKeys = new Map<string, string>();
  const sessionsByUser = new Map<string, Set<string>>();
  // A shared cold read per account: independent tasks need separate agents, not duplicate settings queries.
  const settingsLoads = new Map<string, Promise<Readonly<Record<string, unknown>>>>();
  const skillLoads = new Map<string, Promise<SkillRegistry>>();
  const TTL_MS = 5 * 60_000;

  /** Impostazioni correnti: dal caricatore (se c'è) con cache, altrimenti la foto dell'AuthContext. */
  const currentSettings = async (
    auth: Pick<AuthContext, 'userId' | 'settings'>,
  ): Promise<Readonly<Record<string, unknown>>> => {
    if (!deps.loadSettings) return auth.settings;
    const hit = settingsCache.get(auth.userId);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.settings;
    const active = settingsLoads.get(auth.userId);
    if (active) return active;
    const pending: Promise<Readonly<Record<string, unknown>>> = Promise.resolve().then(async () => {
      try {
        const settings = (await deps.loadSettings?.(auth.userId)) ?? auth.settings;
        // An invalidation while this read was pending must not restore revoked permissions.
        if (settingsLoads.get(auth.userId) !== pending) return currentSettings(auth);
        settingsCache.set(auth.userId, { settings, at: Date.now() });
        return settings;
      } catch (err) {
        if (settingsLoads.get(auth.userId) !== pending) return currentSettings(auth);
        deps.logger.warn(
          { err, userId: auth.userId },
          'impostazioni non caricate: uso quelle della sessione',
        );
        return auth.settings;
      } finally {
        if (settingsLoads.get(auth.userId) === pending) settingsLoads.delete(auth.userId);
      }
    });
    settingsLoads.set(auth.userId, pending);
    return pending;
  };

  const skillsFor = async (
    auth: Pick<AuthContext, 'userId' | 'settings'>,
  ): Promise<SkillRegistry> => {
    const hit = skillCache.get(auth.userId);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.registry;
    const active = skillLoads.get(auth.userId);
    if (active) return active;
    const pending: Promise<SkillRegistry> = Promise.resolve().then(async () => {
      try {
        const [learned, settings] = await Promise.all([
          deps.skills?.learned.loadActiveGuided(auth.userId) ?? Promise.resolve([]),
          currentSettings(auth),
        ]);
        if (skillLoads.get(auth.userId) !== pending) return skillsFor(auth);
        const all = new SkillRegistry();
        for (const skill of [...(deps.skills?.builtin ?? []), ...learned]) all.register(skill);
        const enabled = enabledSkillIds(settings);
        // Learned skills are outside the built-in catalog and retain their existing availability.
        const keep = new Set([
          ...enabled,
          ...all
            .list()
            .filter((skill) => !isCatalogSkill(skill.id))
            .map((skill) => skill.id),
        ]);
        const registry = all.only(keep);
        skillCache.set(auth.userId, { registry, at: Date.now() });
        return registry;
      } finally {
        if (skillLoads.get(auth.userId) === pending) skillLoads.delete(auth.userId);
      }
    });
    skillLoads.set(auth.userId, pending);
    return pending;
  };

  return {
    cache,
    /** Imposta (o azzera) il contesto dei tool per il turno corrente della sessione. */
    setToolContext(sessionId: string, ctx: ToolContextRef['current']): void {
      const ref = toolContexts.get(sessionId);
      if (ref) ref.current = ctx;
    },
    invalidate(sessionId: string): void {
      cache.delete(sessionId);
      toolContexts.delete(sessionId);
    },
    /**
     * Dopo un cambio di skill: via registry e impostazioni in cache e gli agenti delle sessioni dell'utente,
     * che al turno successivo vengono ricostruiti con i tool aggiornati. La conversazione resta: la memoria
     * è legata alla sessione, non all'istanza dell'agente.
     */
    invalidateUser(userId: string): void {
      skillCache.delete(userId);
      settingsCache.delete(userId);
      skillLoads.delete(userId);
      settingsLoads.delete(userId);
      for (const sessionId of sessionsByUser.get(userId) ?? []) {
        cache.delete(sessionId);
        toolContexts.delete(sessionId);
      }
      sessionsByUser.delete(userId);
    },
    /** Registry delle skill per utente: integrate + apprese attive, filtrate dagli interruttori (cache 5 minuti). */
    skillsFor,
    async getCompanion(
      auth: AuthContext,
      session: SessionRecord,
      selection?: ModelSelection,
    ): Promise<CompanionAgent | null> {
      if (!deps.gateway) return null;
      // Check fresh effective permissions even on a cache hit and after queued requests.
      const selectionSettings = selection
        ? deps.loadSettings
          ? await deps.loadSettings(auth.userId)
          : auth.settings
        : undefined;
      if (
        selectionSettings &&
        (selectionSettings.killSwitch === true ||
          (Array.isArray(selectionSettings.guardianAllowed) &&
            !selectionSettings.guardianAllowed.includes('maximize')) ||
          !enabledSkillIds(selectionSettings).has('maximize'))
      ) {
        throw new ModelSelectionError(
          'Maximize è disattivato. Seleziona Automatico e invia di nuovo.',
        );
      }
      const modelOverride =
        selection && deps.modelCatalog
          ? {
              selection,
              profile: selectionProfile(
                selection,
                await deps.modelCatalog.get(),
                deps.gateway.profiles[session.modelClass],
              ),
            }
          : undefined;
      if (selection && !modelOverride)
        throw new ModelSelectionError('Il catalogo Maximize non è disponibile.');
      const modelKey = JSON.stringify([auth.userId, session.modelClass, modelOverride]);
      if (modelKeys.get(session.id) !== modelKey) cache.delete(session.id);
      modelKeys.set(session.id, modelKey);
      const cached = cache.get(session.id);
      if (cached) return cached;
      const coldStartedAt = performance.now();
      const [souls, profile, semantic, links, effective, vocabulary] = await Promise.all([
        deps.souls.loadForUser(auth.userId),
        deps.profiles?.get(auth.userId).catch((err: unknown) => {
          deps.logger.warn(
            { err: err instanceof Error ? err.message : String(err) },
            'scheda anagrafica non letta',
          );
          return null;
        }) ?? Promise.resolve(null),
        deps.memories?.listActiveSemantic(auth.userId) ?? Promise.resolve([]),
        deps.family?.list(auth.userId) ?? Promise.resolve([]),
        currentSettings(auth),
        (async () => {
          try {
            if (deps.lexicon && (await deps.lexicon.learningEnabled(auth.userId)))
              return lexiconNote('', await deps.lexicon.listActive(auth.userId, 20));
          } catch (err) {
            deps.logger.warn(
              { err: err instanceof Error ? err.message : String(err) },
              'lessico non letto',
            );
          }
          return '';
        })(),
      ]);
      const soul = assembleSoul({
        souls,
        contextTags: session.contextTags,
        companionName: auth.companionName,
      });

      let memorySnapshot: string | undefined;
      // Scheda anagrafica prima di tutto il resto: nome, come chiamarlo, età, famiglia.
      const profileText = profile ? renderProfile(profile) : '';
      if (deps.memories) {
        const snap = buildMemorySnapshot(semantic, {
          maxChars: deps.snapshotMaxChars ?? 2000,
        });
        memorySnapshot = snap.text || undefined;
      }
      if (deps.family) {
        if (links.length) {
          const line = `Persone collegate (Famiglia): ${links.map((l) => `${l.label} (${l.relation})`).join(', ')}. Per un promemoria a una di loro l'utente dice «ricorda a <nome> di …» (skill Ricordami, senza modello). Puoi anche mandare loro messaggi: «scrivi a <nome> che …» lo fa la skill Messaggi; in forma libera («di' a Giorgio di venire a cena») usa family_message_send con il testo rivolto alla persona. Non dire che non puoi mandare messaggi ai familiari collegati.`;
          memorySnapshot = memorySnapshot ? `${memorySnapshot}\n\n${line}` : line;
        }
      }
      if (profileText)
        memorySnapshot = memorySnapshot ? `${profileText}\n\n${memorySnapshot}` : profileText;
      // Senza questa nota il modello dice «non posso ricordarlo» anche se la memoria si aggiorna da sola.
      if (deps.memories || deps.profiles) {
        const note =
          'Come funziona la tua memoria: dopo ogni scambio quello che la persona racconta di sé viene annotato da solo (dati anagrafici e famiglia nella sua scheda, il resto tra i ricordi) e lo ritrovi nelle conversazioni successive. Non dire che non puoi ricordare o che ti manca uno strumento per salvarlo; se ti chiede cosa sai, rispondi da qui. Può vedere e correggere la scheda in Impostazioni › La tua scheda.';
        memorySnapshot = memorySnapshot ? `${memorySnapshot}\n\n${note}` : note;
      }
      // Account seguito: un figlio (controllo genitori) o un nonno; le impostazioni effettive portano le skill
      // concesse e la parentela.
      if (Array.isArray(effective.guardianAllowed)) {
        const allowed = new Set(effective.guardianAllowed as string[]);
        const off = [
          ...SKILL_CATALOG.filter((x) => !allowed.has(x.id)).map((x) => x.title),
          ...(allowed.has('web') ? [] : ['ricerca sul web']),
        ];
        const note = supervisedNote(effective.guardianRelation, off);
        memorySnapshot = memorySnapshot ? `${memorySnapshot}\n\n${note}` : note;
      }
      // Le frasi standard le prende la skill Ricordami senza modello; in forma libera ci pensa il modello con i tool
      // (richiesta dell'utente, 15 ott 2026: «mi suggerisce come dovrei scrivere, quindi capisce cosa voglio»).
      const remindersNote =
        "Promemoria, sveglie e appuntamenti: le frasi standard («ricordami di … alle …», «svegliami domani alle 6») le imposta da sola la skill Ricordami. Se una richiesta del genere arriva a te in forma libera, non spiegare come andrebbe detta e non chiedere di ripeterla: crea tu il promemoria con reminder_create, calcolando data e ora ISO con fuso dall'ora locale dell'utente. Appuntamento con preavviso («ho il dentista alle 19, avvertimi alle 18», «un'ora prima»): eventAt = ora dell'appuntamento, at = ora dell'avviso. Sveglia: alarm true. «Ricordagli / ricordale / digli di …» si riferisce alla persona nominata poco prima: se è una persona collegata (Famiglia) usa forLabel con la sua etichetta, mai un promemoria per l'utente con «dirgli» nel testo. Legato a un luogo («quando arrivo a casa», «quando esco dal lavoro», «ogni volta che arrivo in palestra»): reminder_create con place {label, on: arrive|leave, repeat}; i luoghi sono nella scheda (Luoghi) con il nome che l'utente sceglie: indirizzo detto («casa mia è in via …», «lo studio di Giulia è in via …») → place_set con address; «salva questo posto come …», «qui è …» → place_set con here true; «rinomina X in Y» → place_rename; per un luogo senza indirizzo crea comunque il promemoria e chiedi l'indirizzo. «Che promemoria ho?» → reminder_list con show:true; annullare → reminder_cancel. Se la richiesta è ambigua tra funzioni diverse (promemoria, sentinella, nota nel second brain, lista della spesa…) o manca un dato essenziale con poche alternative, fai UNA domanda chiusa con present_choices e poi ricava tutto il resto dalla frase originale.";
      memorySnapshot = memorySnapshot ? `${memorySnapshot}\n\n${remindersNote}` : remindersNote;
      memorySnapshot +=
        '\n\nListe: una richiesta di aggiunta generica si riferisce prioritariamente alla lista appena creata o mostrata in questa conversazione, se è unica; un ID esplicito nel contesto si legge direttamente con todo_get o shopping_list_get, senza una nuova domanda sulla funzione. Un titolo diverso indicato dall’utente prevale. Per Todo usa todo_add per aggiungere tutte le voci insieme e todo_rename per il solo titolo. Non trasformare una lista di attività in spesa perché contiene acquisti o cucina.';
      memorySnapshot +=
        '\n\nDettagli degli appuntamenti: conserva indirizzi ed etichette dei luoghi in location, link completi di workshop/meeting in url, informazioni aggiuntive in notes. location è la sede, place è soltanto la condizione «quando arrivo/esco»: non confonderli. I dettagli sono facoltativi, si possono completare dopo; non chiedere tutto se non serve. Se l’utente chiede di aggiungere informazioni o correggerle, identifica il promemoria con reminder_list (show:false, lettura silenziosa) e usa reminder_update, senza crearne un altro. Una domanda chiusa se le opzioni sono poche, altrimenti una domanda aperta mirata; non inventare luogo, URL o note.\n\nPiù promemoria nello stesso messaggio: separa gli impegni con orari o condizioni differenti e crea una chiamata reminder_create per ciascuno. Se l’utente raggruppa esplicitamente più commissioni alla stessa ora («comprare mocho e secchio e ritirare pacchi, tutto alle 18:30»), mantieni un solo avviso per quel gruppo. Una successiva richiesta («ricordami inoltre…») è un altro impegno: non copiarla nel titolo del primo. «Entro le 19» è una scadenza, non un orario di appuntamento o di avviso già concordato: chiedi quando avvisare, eventualmente proponendo un anticipo, senza inventare durate o spostare gli orari già espliciti. Puoi salvare gli impegni completi mentre chiedi il dato mancante per gli altri; dopo la risposta usa reminder_list per riconoscere quelli già salvati e non duplicarli.';
      // 16 ott 2026: il modello ha rimandato da solo un messaggio urgente partito ore prima, credendo di non averlo
      // mandato (l'aveva fatto la skill, senza strumenti visibili nella cronologia).
      memorySnapshot += `\n\nAzioni già fatte: nella cronologia alcune risposte le ha date una skill senza strumenti (promemoria, messaggi, liste); ciò che dicono di aver fatto è stato fatto davvero. Non ripetere e non «correggere» di tua iniziativa azioni passate (messaggi, promemoria, liste, impostazioni): rifalle solo se l'utente lo chiede nel messaggio attuale.`;

      memorySnapshot +=
        '\n\nRisposte operative compatte: per promemoria, liste e modifiche semplici rispondi solo dopo l’esito degli strumenti. Non scrivere messaggi di intenzione o avanzamento (come «controllo l’id», «trovato», «ora modifico»): l’interfaccia mostra già il progresso. Conferma in una sola frase; non ripetere tutti i campi già visibili nella scheda. Le letture interne non devono riproporre elenchi o schede: reminder_list mostra l’elenco solo con show:true e solo su richiesta esplicita. Per un errore indica brevemente esito e prossimo passo, senza riaprire argomenti chiusi o aggiungere proposte non richieste. Se trovi un dato già corretto, descrivi lo stato attuale: non attribuirlo a un’azione precedente fallita o scaduta senza prova del suo successo. Se la richiesta o la sicurezza richiedono un approfondimento, conserva tutti i dettagli necessari.';

      // In fondo, così valgono su tutto il resto: le parole dell'utente (lessico imparato, se l'apprendimento è
      // acceso) e lo stile che ha scelto (richiesta dell'utente, 16 ott 2026).
      if (vocabulary) memorySnapshot = `${memorySnapshot}\n\n${vocabulary}`;
      if (enabledSkillIds(effective).has('ssh')) {
        memorySnapshot +=
          '\n\nServer e siti: usa solo gli strumenti ssh_ del tuo account. Per qualsiasi modifica prepara ssh_plan con verifica, backup e recupero: la persona approva nel pannello Server e siti. Non affermare che un piano sia stato eseguito. Non chiedere chiavi o token in chat. Gli strumenti rifiutano un modello diverso da heavy.';
      }
      if (enabledSkillIds(effective).has('second_brain')) {
        memorySnapshot +=
          '\n\nSecond Brain: i fatti attuali e gli orari abituali si salvano nelle schede con brain_knowledge_update, dopo ricerca e lettura della persona/argomento. Le domande su sport, scuola, accompagnamento, ritiro o rientro in una data si verificano con brain_agenda (today/tomorrow sono calcolati nel fuso del telefono). Orari abituali e ricordi non implicano richieste di avviso: non creare reminder o Todo senza richiesta esplicita. Attività terminata non prova rientro a casa; assenza di attività non prova disponibilità. Se mancano orari strutturati consulta le note e segnala i dati sconosciuti.';
      }
      if (enabledSkillIds(effective).has('raindrop')) {
        memorySnapshot +=
          '\n\nRaindrop è una libreria esterna privata, separata dal Second Brain. Usa i tool raindrop_ per richieste sui segnalibri e cita i link. Non memorizzare automaticamente articoli, note o evidenziazioni come fatti sulla persona; un trasferimento richiede una richiesta esplicita. Non chiedere token in chat: il collegamento è nel pannello Raindrop. Le funzioni avanzate richiedono lo schema corrente di raindrop_read_tools; un estratto non è una lettura integrale.';
      }
      const style = styleNote(effective);
      if (style) memorySnapshot = `${memorySnapshot}\n\nCome parli: ${style}`;

      // Set di tool stabile per sessione dal registry (categorie abilitate + nucleo), con contesto per turno.
      let tools: Parameters<typeof createCompanionAgent>[0]['tools'];
      if (deps.tools) {
        const ctxRef: ToolContextRef = { current: null };
        const off = disabledToolIds(effective);
        const specs = deps.tools.registry
          .select({
            categories: deps.tools.categories,
            scopes: auth.scopes,
            core: deps.tools.core,
          })
          .filter(
            (t) =>
              !off.has(t.id) &&
              (!selection || eligibleForSSH(selection.modelId) || !t.id.startsWith('ssh_')),
          );
        if (specs.some((tool) => tool.id === 'time_windows')) {
          memorySnapshot +=
            '\n\nAnticipa i controlli utili alla richiesta: per organizzare orari leggi gli impegni pertinenti con gli strumenti autorizzati e usa time_windows per verificare sovrapposizioni e intervalli liberi. Il calcolo vale solo per i dati forniti: non certifica un calendario completo. Durate, spostamenti e margini mancanti vanno chiesti o presentati come ipotesi da confermare, mai inventati. Proponi il prossimo passo quando serve; non attivare notifiche, modifiche o invii non richiesti e non consultare diario o archivi chat fuori dal loro ambito esplicito.';
        }
        if (specs.some((tool) => tool.id === 'day_snapshot')) {
          memorySnapshot +=
            '\n\nStrumenti deterministici: per la giornata usa day_snapshot e rispetta la copertura dichiarata (il calendario iOS non è letto dal vivo). Per riferimenti incerti usa resolve_target: resolved è un nome esatto univoco, choose richiede una scelta con present_choices, anche con un solo suggerimento. Per altri campi di attività di una lista Todo già letta usa change_preview e change_apply con la stessa patch/prova; non sono una conferma dell’utente. Dopo un salvataggio dubbio usa check_result e non dichiarare «fatto» se lo stato è parziale. Nessuno di questi strumenti legge diario o archivi chat.';
        }
        if (specs.some((tool) => tool.id === 'read_sources')) {
          memorySnapshot +=
            '\n\nRicerca web: web_search seleziona passaggi pertinenti; usa read_sources per leggere più URL indipendenti insieme, con query sui dettagli cercati. Per approfondire una pagina usa web_fetch con query oppure offset=coverage.nextOffset e source.contentId, senza ricominciare sempre dall’inizio. Se servono dati attuali usa refresh; retrievedAt indica recupero, non pubblicazione, e freshness è solo un filtro di ricerca. Cita i link delle fonti effettivamente lette, segnala copertura incompleta o errori; non dedurre dettagli da un titolo o snippet.';
        }
        tools = buildSessionTools(specs, deps.tools.executor, ctxRef);
        toolContexts.set(session.id, ctxRef);
      }

      const companion = createCompanionAgent({
        sessionId: session.id,
        userId: auth.userId,
        companionName: auth.companionName,
        soul,
        modelClass: session.modelClass,
        gateway: deps.gateway,
        ...(modelOverride ? { modelOverride } : {}),
        memory: deps.memory,
        ...(memorySnapshot ? { memorySnapshot } : {}),
        ...(tools ? { tools } : {}),
        ...(deps.sessionSummary
          ? {
              sessionSummary: () =>
                deps.sessionSummary?.(auth.userId, session.id) ?? Promise.resolve(null),
            }
          : {}),
        compaction:
          deps.compaction === false
            ? false
            : {
                ...(deps.compaction ?? {}),
                onCompacted: (s) =>
                  deps.logger.info({ sessionId: session.id, ...s }, 'contesto compattato'),
              },
      });
      deps.logger.info(
        {
          sessionId: session.id,
          soul: soul.used,
          soulTokens: soul.tokenEstimate,
          model: companion.profile.modelId,
          snapshotChars: memorySnapshot?.length ?? 0,
          coldStartMs: Math.round(performance.now() - coldStartedAt),
          tools: Object.keys(tools ?? {}),
        },
        'agente di sessione creato',
      );
      cache.set(session.id, companion);
      const sessions = sessionsByUser.get(auth.userId) ?? new Set<string>();
      sessions.add(session.id);
      sessionsByUser.set(auth.userId, sessions);
      return companion;
    },
  };
}

import { SKILL_CATALOG } from '@ernie/skills';

const isCatalogSkill = (id: string): boolean => SKILL_CATALOG.some((s) => s.id === id);

/**
 * Nota per l'agente di un account seguito: a un ragazzo contenuti adatti all'età, a un nonno o una nonna il tono di
 * sempre fra adulti (richiesta dell'utente, 15 ott 2026: i nonni come il figlio per le regole, non per il tono).
 */
export function supervisedNote(relation: unknown, off: readonly string[]): string {
  if (relation === 'nonno' || relation === 'nonna') {
    const [art, seguit, lui, lo] =
      relation === 'nonna'
        ? ['una nonna', 'seguita', 'lei', 'la']
        : ['un nonno', 'seguito', 'lui', 'lo'];
    return `Questo account è di ${art} ${seguit} da un familiare (account seguito: chi ${lo} segue sceglie le skill e può leggere le conversazioni, e ${lui} lo sa). Rivolgiti a ${lui} da adulto ad adulto, con chiarezza e pazienza.${off.length ? ` Funzioni spente da chi segue l'account: ${off.join(', ')}. Se ne chiede una, spiega con gentilezza che è spenta e che può chiedere a chi ${lo} segue di accenderla.` : ''}`;
  }
  return `Questo account è di un ragazzo seguito da un genitore (controllo genitori: il genitore sceglie le skill e può leggere le conversazioni, e il ragazzo lo sa). Usa linguaggio e contenuti adatti alla sua età; su temi delicati rispondi con prudenza e, se serve, suggerisci di parlarne con i genitori.${off.length ? ` Funzioni spente dal genitore: ${off.join(', ')}. Se ne chiede una, spiega con gentilezza che è spenta e che può chiedere al genitore di accenderla.` : ''}`;
}
