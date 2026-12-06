import { randomUUID } from 'node:crypto';
import {
  type ApprovalStore,
  type CompanionAgent,
  runTurn as defaultRunTurn,
  type EmotionInput,
  inferEmotion,
  type PendingApprovals,
  RunContext,
  routeCommand,
  type SteerNote,
  type TurnInput,
} from '@ernie/agent-core';
import {
  type Clarification,
  type ClarifyInput,
  clarificationNote,
  type DecisionRouter,
  REQUEST_RESOLUTION_ACTIVATION,
  type RouteDecision,
  type SkillCheckInput,
  type SkillCheckResult,
} from '@ernie/jev-router';
import {
  formatMemoryNotices,
  formatProfileNotices,
  formatRetrievedMemories,
  type MemoryRepository,
  type ProfileStore,
} from '@ernie/memory';
import {
  BudgetExceededError,
  type BudgetGuard,
  eligibleForSSH,
  type LlmCallRecorder,
  type ModelSelection,
  ModelSelectionError,
} from '@ernie/model-gateway';
import type { Logger } from '@ernie/observability';
import {
  type AgentEvent,
  type ClientEvent,
  type ContentBlock,
  createEvent,
  EventDeduper,
  type EventType,
  type PayloadInputOf,
  PROTOCOL_MINOR,
  PROTOCOL_VERSION,
  parseClientEvent,
  toolDisplayName,
} from '@ernie/protocol';
import {
  type DeterministicSkill,
  enabledSkillIds,
  formatFiredIntents,
  type IntentStore,
  requiresSshModel,
  SKILL_CATALOG,
  type SkillRegistry,
  TODO_PLANNING_FALLBACK,
} from '@ernie/skills';
import type { ToolContextRef, ToolRuleStore } from '@ernie/tools';
import { z } from 'zod';
import type { AuthContext } from '../auth.js';
import { type ClarificationRecord, interpretationBlock, isCorrection } from '../clarify.js';
import { formatDeviceContext } from '../device-context.js';
import {
  attachmentInstructions,
  type DocumentsFlow,
  parseDocumentRequest,
  parseSchemaCommand,
} from '../documents-flow.js';
import {
  HABIT_OFFER,
  HABIT_SAVE,
  habitChatIntent,
  habitLabelKey,
  habitPlaceDismissal,
  habitScheduleQuestion,
  habitTimezone,
  parseHabitTeaching,
  referencesHabitDraft,
} from '../habits/chat.js';
import { HabitsError, type HabitsService } from '../habits/service.js';
import {
  listReferenceNote,
  mayReferenceList,
  recentListReference,
  requestsTaskList,
} from '../list-continuity.js';
import { type PerformanceObservation, ServerTurnTrace } from '../performance.js';
import {
  isExplicitReminderStart,
  lastAssistantQuestion,
  type ResolverChoice,
  resolveChoice,
} from '../resolver-choice.js';
import type { RouterDecisionRecorder } from '../router/recorder.js';
import { SessionForbiddenError, type SessionRecord, type SessionStore } from '../sessions/store.js';
import { videoContentInstructions } from '../video-flow.js';
import { youtubeLinksIn } from '../youtube-metadata.js';

/** Ora e posizione del telefono per i tool (es. note del second brain annotate «qui»). */
function toolDevice(d: NonNullable<ClientEventOf<'user.message'>['payload']['device']>) {
  return {
    ...(d.timezone ? { timezone: d.timezone } : {}),
    ...(d.location
      ? {
          location: {
            latitude: d.location.latitude,
            longitude: d.location.longitude,
            ...(d.location.place ? { place: d.location.place } : {}),
          },
        }
      : {}),
  };
}

/** I fallimenti delle letture facoltative sono gestiti nel loro punto originale, senza rejection pendenti. */
function readResult<T>(result: PromiseSettledResult<T>): T {
  if (result.status === 'rejected') throw result.reason;
  return result.value;
}

type ClientEventOf<T extends ClientEvent['type']> = Extract<ClientEvent, { type: T }>;

export interface SocketLike {
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export interface TurnOutcomeInfo {
  userId: string;
  sessionId: string;
  requestId: string;
  userText: string;
  route: string;
  modelClass: string;
  model?: string;
  outcome: 'completed' | 'cancelled' | 'error' | 'loop';
  costUsd: number;
  llmCalls: number;
  toolCalls: number;
  latencyMs: number;
}

export interface ConnectionDeps {
  readonly habitsContext?: (userId: string, text: string) => Promise<string | null>;
  readonly habitsChat?: Pick<HabitsService, 'learnSchedule' | 'declaredToday'> &
    Partial<Pick<HabitsService, 'dismissPlaceQuestion'>>;
  readonly logger: Logger;
  readonly recordPerformance?: (userId: string, observation: PerformanceObservation) => void;
  readonly store: SessionStore;
  readonly recorder: LlmCallRecorder;
  readonly budget: BudgetGuard;
  readonly dailyBudgetUsd: number;
  readonly refreshAuth?: (auth: AuthContext) => Promise<AuthContext | null>;
  /** Costruisce (o recupera dalla cache) l'agente della sessione. Null se nessun provider è configurato. */
  readonly getCompanion: (
    auth: AuthContext,
    session: SessionRecord,
    selection?: ModelSelection,
  ) => Promise<CompanionAgent | null>;
  /** Invalida l'agente in cache (cambio di classe o di contesto). */
  readonly invalidateCompanion: (sessionId: string) => void;
  readonly router: DecisionRouter;
  readonly decisions: RouterDecisionRecorder;
  /**
   * Chiarimento interno (15 ott 2026): se Jev giudica il messaggio poco chiaro o l'utente corregge la risposta
   * precedente, un modello leggero fa domande chiuse sul testo e Jev risponde; la nota entra nel contesto del turno.
   */
  readonly clarify?: {
    readonly run: (
      ctx: { userId: string; sessionId: string; requestId: string },
      input: ClarifyInput,
    ) => Promise<Clarification | null>;
    readonly known: (userId: string) => Promise<{ people: string[]; places: string[] }>;
    readonly record?: (r: ClarificationRecord) => Promise<void>;
    readonly thresholds: { readonly ambiguity: number; readonly correction: number };
  };
  /**
   * Controllo dei comandi rapidi (15 ott 2026): prima di eseguire senza modello un'azione riconosciuta da una skill,
   * Jev confronta quello che la skill ha capito con la frase; se non è fedele, decide il modello con gli strumenti.
   */
  readonly skillCheck?: {
    readonly run: (input: SkillCheckInput) => Promise<SkillCheckResult | null>;
    readonly threshold: number;
    readonly record?: (r: ClarificationRecord) => Promise<void>;
  };
  /** Ricerca 11, S2: scheda «Fonti» con le pagine citate e verificate a fine turno. */
  readonly citations?: (requestId: string, text: string) => ContentBlock | null;
  /** Ricerca 11, S1: promemoria a evento che scattano sulle parole del messaggio (senza modello). */
  readonly intents?: Pick<IntentStore, 'fire'>;
  /** Ricerca 11, C4: esiti silenziosi delle sentinelle, letti una volta dal turno successivo. */
  readonly silentRuns?: (
    userId: string,
  ) => Promise<Array<{ title: string; summary: string; at: Date }>>;
  readonly approvals?: {
    store: ApprovalStore;
    pending: PendingApprovals;
    /** «Consenti sempre» dalla scheda di conferma (v1.9). */
    rules?: Pick<ToolRuleStore, 'allowFromApproval'>;
  };
  readonly memories?: {
    readonly repo: MemoryRepository;
    readonly retrievalLimit: number;
    /** Chiamato a fine turno: episodio deterministico e consolidamento asincrono. */
    readonly afterTurn: (info: TurnOutcomeInfo) => Promise<void>;
  };
  /** Scheda anagrafica: i cambiamenti emersi in chat si comunicano una volta, al turno dopo. */
  readonly profiles?: ProfileStore;
  /** Fresh, bounded canonical work + explicit preferences, shared across conversations. No LLM call. */
  readonly continuity?: (
    userId: string,
    sessionId: string,
    text: string,
    timezone?: string,
  ) => Promise<{ text: string; untrusted: boolean }>;
  /** Second brain (B2): nota pertinente da accennare in una riga, senza modello; null se non c'è. */
  readonly brainSuggest?: (
    userId: string,
    text: string,
    exclude: readonly string[],
  ) => Promise<{ path: string; title: string; when: string; passage: string } | null>;
  /** Sezione salute: avvisi dopo un nuovo referto (blocco per il contesto), detti una volta. */
  readonly healthNotices?: (userId: string) => Promise<string | null>;
  /** Second brain (B2): proposta di travaso dalla memoria (blocco per il contesto), al più una per conversazione. */
  readonly brainTransfer?: (userId: string) => Promise<string | null>;
  /**
   * Turni risolti senza modello (skill deterministiche, comandi): salvati nella cronologia della sessione sul
   * server, così il registro del controllo genitori è completo e l'agente ne sa qualcosa nei turni dopo.
   */
  readonly recordLocalTurn?: (
    userId: string,
    sessionId: string,
    userText: string,
    reply: string,
    route: 'deterministic' | 'skill',
  ) => Promise<void>;
  /** Tool e skill (M5): categorie per Jev, contesto per turno, skill deterministiche prima di Jev. */
  readonly tools?: {
    readonly categories: readonly string[];
    readonly setToolContext: (sessionId: string, ctx: ToolContextRef['current']) => void;
    /** Durata della contaminazione di sessione dopo contenuto non fidato. */
    readonly taintTtlSeconds?: number;
  };
  readonly skills?: {
    readonly registryFor: (
      auth: Pick<AuthContext, 'userId' | 'settings'>,
    ) => Promise<SkillRegistry>;
  };
  /** Allegati (v1.3): descrizione di un documento già caricato, per annotare il messaggio al modello. */
  readonly documents?: {
    readonly describe: (
      userId: string,
      id: string,
    ) => Promise<{ id: string; title: string; pages: number; source: string } | null>;
    /** Percorso deterministico (riassunto e schema dell'allegato, schema di un documento per titolo). */
    readonly flow?: DocumentsFlow;
  };
  readonly runTurn?: (input: TurnInput) => Promise<unknown>;
}

const NULL_UUID = '00000000-0000-4000-8000-000000000000';
const uuid = z.uuid();
/** Domande semplici di fila dopo le quali una sessione heavy torna standard (la seconda risponde già standard). */
const SIMPLE_TURNS_TO_LOWER = 2;

const localDecision = (
  route: 'deterministic' | 'skill',
  modelClass: RouteDecision['modelClass'],
  latencyMs: number,
  skillId: string | null = null,
): RouteDecision => ({
  route,
  modelClass,
  deepReasoning: false,
  needsMemory: false,
  toolCategories: [],
  skillId,
  riskSignal: 0,
  confidence: 1,
  source: 'deterministic',
  costUsd: 0,
  inputTokens: 0,
  latencyMs,
});

/** Gestisce una connessione WebSocket: una sessione per connessione, un turno attivo per volta. */
export class ClientConnection {
  private sessionId: string | undefined;
  private session: SessionRecord | undefined;
  private readonly dedupe = new EventDeduper(2048);
  private readonly activeTurns = new Map<string, AbortController>();
  private readonly preparingTurns = new Map<string, AbortController>();
  /** Precisazioni in attesa del prossimo passo del modello, per turno (protocollo v1.10). */
  private readonly steers = new Map<string, SteerNote[]>();
  /** Note del second brain già accennate in questa conversazione (una volta per nota). */
  private readonly brainSuggested = new Set<string>();
  /** La proposta di travaso si valuta una volta per conversazione. */
  private brainTransferChecked = false;
  /** Domanda di una skill in attesa di risposta nel messaggio successivo (es. «a che ora?»), 10 minuti. */
  private pendingFollowUp: { skillId: string; awaiting: unknown; until: number } | null = null;
  /** Barge-in: fino a quale carattere l'utente ha sentito la risposta che ha interrotto (per correlationId). */
  private readonly spokenThrough = new Map<string, number>();
  /** Ultima risposta interrotta dall'utente: ciò che ha sentito e ciò che non ha sentito (per il turno successivo). */
  private interruptedReply: { heard: string; unheard: string } | undefined;
  /** Ultimi scambi (max 6 righe) per lo state del router: non persistiti. */
  private readonly recentTurns: string[] = [];
  /** Domande di fila che Jev giudica semplici: alla seconda una sessione heavy torna standard. */
  private simpleStreak = 0;
  private sending: Promise<void> = Promise.resolve();
  private closed = false;
  private requestInFlight: string | undefined;
  private performanceTrace: ServerTurnTrace | undefined;
  private replaying = false;

  constructor(
    private socket: SocketLike,
    private auth: AuthContext,
    private readonly deps: ConnectionDeps,
  ) {}

  /** La connessione può cadere mentre il lavoro continua: si cambia solo il trasporto. */
  attach(socket: SocketLike, auth: AuthContext = this.auth): void {
    if (auth.userId !== this.auth.userId || auth.apiKeyId !== this.auth.apiKeyId)
      throw new Error('identità della connessione diversa');
    this.auth = auth;
    if (this.closed) this.performanceTrace?.reconnect();
    if (this.socket !== socket) this.socket.close(1000, 'session resumed');
    this.socket = socket;
    this.closed = false;
    this.replaying = Boolean(this.sessionId);
  }

  detach(socket: SocketLike): boolean {
    if (socket !== this.socket) return false;
    this.closed = true;
    return true;
  }

  /** Punto d'ingresso per ogni frame ricevuto. Non lancia mai: gli errori tornano al client come eventi `error`. */
  async handleRaw(data: string | Buffer): Promise<void> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(typeof data === 'string' ? data : data.toString('utf8'));
    } catch {
      await this.sendError('invalid_json', 'Messaggio non valido', false);
      return;
    }
    let event: ClientEvent;
    try {
      event = parseClientEvent(parsed);
    } catch {
      await this.sendError('invalid_event', 'Evento non conforme al protocollo v1', false);
      return;
    }
    if (this.dedupe.isDuplicate(event.id)) return;
    try {
      await this.dispatch(event);
    } catch (err) {
      if (event.type === 'session.start') this.replaying = false;
      this.deps.logger.error({ err, type: event.type }, "errore nella gestione dell'evento");
      if (err instanceof ModelSelectionError)
        await this.sendError('model_selection', err.message, false, event.correlationId);
      else await this.sendError('internal_error', 'Errore interno', true, event.correlationId);
    }
  }

  async close(): Promise<void> {
    this.closed = true;
    for (const ac of this.activeTurns.values()) ac.abort();
    for (const ac of this.preparingTurns.values()) ac.abort();
    this.activeTurns.clear();
  }

  get userId(): string {
    return this.auth.userId;
  }

  /** Evento server→client fuori turno (es. stato di un'automazione): solo con sessione avviata. */
  async push<T extends EventType>(type: T, payload: PayloadInputOf<T>): Promise<boolean> {
    if (!this.sessionId || this.closed) return false;
    await this.send(type, payload, randomUUID());
    return true;
  }

  // ---------- dispatch ----------

  private async dispatch(event: ClientEvent): Promise<void> {
    switch (event.type) {
      case 'session.start':
        return this.onSessionStart(event);
      case 'user.message':
        return this.onUserMessage(event);
      case 'user.cancel': {
        const ac =
          this.activeTurns.get(event.payload.targetCorrelationId) ??
          this.preparingTurns.get(event.payload.targetCorrelationId);
        if (ac) {
          if (event.payload.spokenThroughIndex !== undefined)
            this.spokenThrough.set(
              event.payload.targetCorrelationId,
              event.payload.spokenThroughIndex,
            );
          ac.abort();
        }
        return;
      }
      case 'user.steer':
        return this.onUserSteer(event);
      case 'session.ping':
        await this.send(
          'session.pong',
          { serverTime: new Date().toISOString() },
          event.correlationId,
          false,
        );
        return;
      case 'tool.confirmation.respond': {
        if (!this.deps.approvals) {
          await this.sendError(
            'not_implemented',
            'Conferme dei tool non attive',
            false,
            event.correlationId,
          );
          return;
        }
        const decision = event.payload.decision === 'approve' ? 'approved' : 'denied';
        const outcome = await this.deps.approvals.store.resolve(
          this.auth.userId,
          event.payload.approvalId,
          decision,
        );
        if (outcome === 'not_found') {
          await this.sendError(
            'approval_not_found',
            'Approvazione inesistente o già decisa',
            false,
            event.correlationId,
          );
          return;
        }
        // «Consenti sempre»: la regola nasce solo da un'approvazione valida e solo per tool ammessi.
        if (outcome === 'approved' && event.payload.always && this.deps.approvals.rules) {
          try {
            const rule = await this.deps.approvals.rules.allowFromApproval(
              this.auth.userId,
              event.payload.approvalId,
            );
            this.deps.logger.info(
              { userId: this.auth.userId, toolId: rule?.toolId ?? null },
              rule ? 'regola «consenti sempre» creata' : 'regola «consenti sempre» non ammessa',
            );
          } catch (err) {
            this.deps.logger.warn({ err }, 'regola «consenti sempre» non salvata');
          }
        }
        this.deps.approvals.pending.settle(event.payload.approvalId, outcome);
        await this.send(
          'tool.confirmation.resolved',
          { approvalId: event.payload.approvalId, decision: outcome },
          event.correlationId,
        );
        return;
      }
      default:
        return;
    }
  }

  private async onSessionStart(
    event: Extract<ClientEvent, { type: 'session.start' }>,
  ): Promise<void> {
    if (!uuid.safeParse(event.sessionId).success) {
      await this.sendError('invalid_session', 'sessionId non valido', false, event.correlationId);
      return;
    }
    if (this.sessionId && this.sessionId !== event.sessionId) {
      await this.sendError(
        'session_mismatch',
        "Questa connessione è già legata a un'altra sessione",
        false,
        event.correlationId,
      );
      return;
    }
    let session: SessionRecord;
    try {
      session = await this.deps.store.ensure(
        this.auth.userId,
        this.auth.apiKeyId,
        event.sessionId,
        event.payload.clientInfo ?? {},
      );
    } catch (err) {
      if (err instanceof SessionForbiddenError) {
        // Dopo un riaggancio `replaying` era rimasto vero: l'errore si salvava senza arrivare al client.
        this.replaying = false;
        await this.sendError(
          'session_forbidden',
          'Sessione non disponibile',
          false,
          event.correlationId,
        );
        return;
      }
      throw err;
    }
    this.sessionId = session.id;
    this.session = session;

    const resumeFrom = event.payload.resumeFromSeq;
    let replay: AgentEvent[] = [];
    const replayTask = this.sending.then(async () => {
      replay =
        resumeFrom === undefined
          ? []
          : (await this.deps.store.replay(session.id, resumeFrom)).filter(
              (e) => e.type !== 'session.started',
            );
      for (const e of replay) if (!this.closed) this.socket.send(JSON.stringify(e));
      this.replaying = false;
    });
    this.sending = replayTask.catch(() => {});
    await replayTask;
    await this.send(
      'session.started',
      {
        serverTime: new Date().toISOString(),
        protocolVersion: PROTOCOL_VERSION,
        protocolMinor: PROTOCOL_MINOR,
        safeRequestReplay: true,
        ...(resumeFrom === undefined
          ? {}
          : { resumedFromSeq: resumeFrom, replayed: replay.length }),
      },
      event.correlationId,
    );
  }

  /**
   * Discesa della classe (richiesta dell'utente, 16 ott 2026). La sessione sale a heavy con la prima richiesta
   * complessa e prima ci restava fino alla fine: Opus con ragionamento scriveva la prima parola dopo 3–9 s e costava
   * circa cinque volte tanto anche per «e quanto ci vuole?». Ora alla seconda domanda semplice di fila (Jev vuole
   * `standard` con sicurezza, senza ragionamento esteso) la sessione torna standard, e quella domanda risponde già
   * standard. Non scende se heavy l'ha scelto l'utente con «/classe heavy».
   */
  private async settleModelClass(
    decision: RouteDecision,
    sessionId: string,
  ): Promise<RouteDecision> {
    if (!this.session) return decision;
    if (decision.requestedModelClass === 'heavy') this.simpleStreak = 0;
    if (decision.requestedModelClass !== 'standard') return decision;
    this.simpleStreak++;
    if (this.session.modelClass !== 'heavy' || this.simpleStreak < SIMPLE_TURNS_TO_LOWER)
      return decision;
    if (await this.deps.store.isModelClassPinned(sessionId)) return decision;
    const effective = await this.deps.store.lowerModelClass(this.auth.userId, sessionId);
    this.session = { ...this.session, modelClass: effective };
    this.deps.invalidateCompanion(sessionId);
    this.deps.logger.info(
      { sessionId, simpleTurns: this.simpleStreak },
      'sessione riportata a standard',
    );
    return { ...decision, modelClass: effective === 'heavy' ? 'heavy' : 'standard' };
  }

  private async onUserMessage(
    event: Extract<ClientEvent, { type: 'user.message' }>,
  ): Promise<void> {
    const receivedAt = performance.now();
    if (!this.sessionId || !this.session) {
      await this.sendError('no_session', 'Invia prima session.start', false, event.correlationId);
      return;
    }
    if (event.sessionId !== this.sessionId) {
      await this.sendError(
        'session_mismatch',
        'sessionId diverso da quello della connessione',
        false,
        event.correlationId,
      );
      return;
    }
    if (this.requestInFlight === event.correlationId) {
      await this.send(
        'session.pong',
        { serverTime: new Date().toISOString() },
        event.correlationId,
        false,
      );
      return;
    }
    if (this.requestInFlight || this.activeTurns.size > 0) {
      await this.sendError(
        'busy',
        'Ernie sta ancora rispondendo: il messaggio partirà subito dopo.',
        true,
        event.correlationId,
      );
      return;
    }
    // Prenotazione sincrona prima di qualunque await: anche il routing è parte del turno.
    this.requestInFlight = event.correlationId;
    const ac = new AbortController();
    this.preparingTurns.set(event.correlationId, ac);
    try {
      if (this.deps.refreshAuth) {
        const fresh = await this.deps.refreshAuth(this.auth);
        if (!fresh || fresh.userId !== this.auth.userId || fresh.apiKeyId !== this.auth.apiKeyId) {
          await this.sendError(
            'unauthorized',
            'La chiave di accesso non è più valida.',
            false,
            event.correlationId,
          );
          this.socket.close(1008, 'unauthorized');
          return;
        }
        this.auth = fresh;
      }
      if (this.auth.settings.killSwitch === true) {
        await this.sendError(
          'disabled',
          'Interruttore di emergenza attivo.',
          false,
          event.correlationId,
        );
        return;
      }
      if (!(await this.deps.store.claimRequest(this.sessionId, event.correlationId))) {
        const prior = (await this.deps.store.replay(this.sessionId, -1)).filter(
          (e) => e.correlationId === event.correlationId,
        );
        for (const e of prior) if (!this.closed) this.socket.send(JSON.stringify(e));
        if (
          !prior.some((e) =>
            ['assistant.completed', 'assistant.cancelled', 'error'].includes(e.type),
          )
        )
          await this.sendError(
            'request_interrupted',
            'La richiesta è stata interrotta sul server. Le azioni già eseguite sono conservate; controlla il risultato prima di ripeterla.',
            false,
            event.correlationId,
          );
        return;
      }
      ac.signal.throwIfAborted();
      this.performanceTrace = new ServerTurnTrace(
        this.sessionId,
        event.correlationId,
        event.payload.inputMode,
        receivedAt,
      );
      await this.executeUserMessage(event, ac);
    } catch (err) {
      if (!ac.signal.aborted) throw err;
      await this.send(
        'assistant.cancelled',
        { reason: this.closed ? 'server' : 'user' },
        event.correlationId,
      );
    } finally {
      this.preparingTurns.delete(event.correlationId);
      if (!this.activeTurns.has(event.correlationId)) {
        this.requestInFlight = undefined;
        // Turno chiuso senza modello (comando, skill, errore): le precisazioni diventano messaggi nuovi.
        await this.flushLateSteers(event.correlationId);
      }
    }
  }

  /**
   * Precisazione durante una risposta (richiesta dell'utente, 25 ott 2026: «entra senza fermare»). Si conserva per il
   * turno bersaglio e il modello la riceve al passo successivo; se il turno non è più in corso, `late` subito.
   */
  private async onUserSteer(event: Extract<ClientEvent, { type: 'user.steer' }>): Promise<void> {
    const target = event.payload.targetCorrelationId;
    if (!this.sessionId || event.sessionId !== this.sessionId) {
      await this.sendError(
        'session_mismatch',
        'sessionId diverso da quello della connessione',
        false,
        event.correlationId,
      );
      return;
    }
    if (!this.activeTurns.has(target) && !this.preparingTurns.has(target)) {
      await this.send('assistant.steer', { steerId: event.id, status: 'late' }, target);
      return;
    }
    const list = this.steers.get(target) ?? [];
    list.push({ id: event.id, text: event.payload.text, inputMode: event.payload.inputMode });
    this.steers.set(target, list.slice(-5));
  }

  private async flushLateSteers(correlationId: string): Promise<void> {
    const left = this.steers.get(correlationId) ?? [];
    this.steers.delete(correlationId);
    for (const note of left)
      await this.send('assistant.steer', { steerId: note.id, status: 'late' }, correlationId);
  }

  private async executeUserMessage(
    event: Extract<ClientEvent, { type: 'user.message' }>,
    ac: AbortController,
  ): Promise<void> {
    if (!this.sessionId || !this.session) return;
    const t0 = Date.now();
    const correlationId = event.correlationId;
    const sessionId = this.sessionId;
    const text = event.payload.text;
    const skills = this.deps.skills ? await this.deps.skills.registryFor(this.auth) : null;
    ac.signal.throwIfAborted();
    // Gli allegati correnti sono indicati a Jev e nel contesto del modello, separati dalla cronologia.
    const attachments = event.payload.attachments ?? [];
    // A choice belongs to the preceding request, including after reconnect/server restart.
    // Any other new input consumes/discards it; never attach an old answer to a later task.
    const pendingChoice = await this.deps.store.takeResolverChoice(this.auth.userId, sessionId);
    if (
      !attachments.length &&
      (await this.tryHabitChat(event, sessionId, t0, pendingChoice, ac.signal))
    )
      return;
    const selectedChoice = attachments.length ? undefined : resolveChoice(pendingChoice, text);
    const choice =
      selectedChoice &&
      (selectedChoice.skillId === null ||
        selectedChoice.skillId === undefined ||
        skills?.get(selectedChoice.skillId))
        ? selectedChoice
        : undefined;
    const taskListCreation =
      !attachments.length && requestsTaskList(text) && !!skills?.guided('todo');
    const recentList =
      !attachments.length && !taskListCreation && mayReferenceList(text)
        ? recentListReference(
            text,
            sessionId,
            await this.deps.store.replay(sessionId, -1).catch(() => []),
          )
        : undefined;
    const listSkill =
      recentList?.kind === 'todo' ? 'todo' : recentList ? 'shopping_list' : undefined;
    const listContinuation =
      recentList && listSkill && skills?.get(listSkill)
        ? { skillId: listSkill, note: listReferenceNote(recentList) }
        : taskListCreation
          ? {
              skillId: 'todo',
              note: 'L’utente chiede una lista di attività personali, non la spesa. Crea una lista Todo semplice anche vuota se non ha ancora elencato le voci. Non chiedere quale funzione usare e non inventare orari.',
            }
          : undefined;
    const attachmentNotes: string[] = [];
    for (const a of attachments) {
      const d = await this.deps.documents?.describe(this.auth.userId, a.id);
      ac.signal.throwIfAborted();
      if (!d) {
        await this.sendError(
          'document_not_found',
          'Documento allegato inesistente',
          false,
          correlationId,
        );
        return;
      }
      attachmentNotes.push(
        `[Allegato a questo messaggio: documento «${d.title}», id=${d.id}, ${d.pages} ${d.pages === 1 ? 'pagina' : 'pagine'}, fonte ${d.source}. Lavora SOLO su questo documento (questo id), non su documenti precedenti.]`,
      );
    }
    // Solo studio esplicito: riassunto e schema. Ogni altro allegato viene letto e riconosciuto dal modello.
    const flow = skills?.guided('documenti') ? this.deps.documents?.flow : undefined;
    const attachedId = attachments[0]?.id;
    if (flow && attachedId && attachments.length === 1) {
      const req = parseDocumentRequest(text);
      if (req.study && !req.question) {
        const reply = await this.runDocumentsFlow(
          () =>
            flow.attached(
              { userId: this.auth.userId, sessionId, requestId: correlationId, signal: ac.signal },
              attachedId,
              req,
            ),
          correlationId,
          t0,
          text,
          ac.signal,
        );
        if (reply) return;
      }
    } else if (flow && attachments.length === 0) {
      const cmd = parseSchemaCommand(text);
      if (cmd) {
        const reply = await this.runDocumentsFlow(
          () =>
            flow.schemaByTitle(
              { userId: this.auth.userId, sessionId, requestId: correlationId, signal: ac.signal },
              cmd.title,
              cmd.type,
            ),
          correlationId,
          t0,
          text,
          ac.signal,
        );
        if (reply) return;
      }
    }
    // La riga dell'allegato precede il testo: il modello la vede subito e non la scambia per un riferimento a documenti passati.
    const modelText = attachmentNotes.length
      ? `${attachmentNotes.join('\n')}\n\n${text}`
      : choice
        ? `${'followup' in choice ? choice.note : choice.message}\nScelta: ${text}`
        : text;
    // Tetto di spesa: il titolare può alzarlo o toglierlo (0); per gli altri account vale al massimo quello del
    // server, che un valore personale può solo abbassare (revisione del 16 ott 2026: un account seguito poteva
    // mettere 0, cioè nessun limite).
    const own = this.auth.settings.dailyBudgetUsd;
    const budget =
      this.auth.role === 'owner'
        ? typeof own === 'number'
          ? own
          : this.deps.dailyBudgetUsd
        : typeof own === 'number' && own > 0
          ? Math.min(own, this.deps.dailyBudgetUsd || own)
          : this.deps.dailyBudgetUsd;

    // 1) Router deterministico: comandi riconosciuti → nessuna chiamata a Jev né a un modello.
    const command = routeCommand(text, {
      companionName: this.auth.companionName,
      modelClass: this.session.modelClass,
      contextTags: this.session.contextTags,
      spentTodayUsd: await this.spentToday(),
      budgetUsd: budget,
      role: this.auth.role,
    });
    if (command.kind !== 'none' && attachments.length === 0) {
      ac.signal.throwIfAborted();
      if (command.kind === 'set_class') {
        const effective =
          command.modelClass === 'heavy'
            ? await this.deps.store.raiseModelClass(this.auth.userId, sessionId, 'heavy')
            : await this.deps.store.lowerModelClass(this.auth.userId, sessionId);
        await this.deps.store.pinModelClass(sessionId, command.modelClass === 'heavy');
        this.simpleStreak = 0;
        this.session = { ...this.session, modelClass: effective };
        this.deps.invalidateCompanion(sessionId);
      } else if (command.kind === 'set_context') {
        await this.deps.store.setContextTags(this.auth.userId, sessionId, command.tags);
        this.session = { ...this.session, contextTags: command.tags };
        this.deps.invalidateCompanion(sessionId);
      }
      await this.deps.decisions.record(
        this.auth.userId,
        sessionId,
        correlationId,
        localDecision('deterministic', this.session.modelClass, Date.now() - t0),
      );
      await this.replyLocally('deterministic', command.text, correlationId, t0, text);
      return;
    }

    // 2) Skill deterministiche (procedure note): riconosciute con regole, eseguite senza modelli.
    // Risposta a una domanda della skill nel turno prima («alle 9» dopo «a che ora?»): vale una volta sola.
    const pending = this.pendingFollowUp;
    this.pendingFollowUp = null;
    let followUpMatch: { skill: DeterministicSkill; plan: unknown } | null = null;
    if (pending && pending.until > Date.now() && attachments.length === 0 && skills) {
      const skill = skills.get(pending.skillId);
      if (skill?.kind === 'deterministic' && skill.followUp) {
        const plan = skill.followUp(pending.awaiting, text);
        if (plan) followUpMatch = { skill, plan };
      }
    }
    let match =
      choice || listContinuation
        ? null
        : (followUpMatch ?? (attachments.length === 0 ? (skills?.match(text) ?? null) : null));
    // Il comando rapido ha capito tutta la frase? Se no, la richiesta passa al modello (le risposte a una domanda
    // della skill, «alle 9», sono brevi: non si controllano).
    let skillNote: string | undefined;
    if (match && !followUpMatch) {
      skillNote = await this.checkSkillPlan(
        match,
        text,
        event.payload.inputMode,
        sessionId,
        correlationId,
        event.payload.device?.timezone,
      );
      if (skillNote) match = null;
    }
    // Promemoria a evento: confronto full-text del messaggio, mai sulla frase che ne crea uno.
    ac.signal.throwIfAborted();
    const fired =
      this.deps.intents && attachments.length === 0 && match?.skill.id !== 'promemoria_evento'
        ? await this.deps.intents.fire(this.auth.userId, text).catch(() => [])
        : [];
    const firedNote = formatFiredIntents(fired);
    if (match) {
      ac.signal.throwIfAborted();
      const loc = event.payload.device?.location;
      const raw = await match.skill.run(match.plan, {
        userId: this.auth.userId,
        sessionId,
        requestId: correlationId,
        ...(loc
          ? {
              device: {
                location: {
                  latitude: loc.latitude,
                  longitude: loc.longitude,
                  ...(loc.accuracyM !== undefined ? { accuracyM: loc.accuracyM } : {}),
                  ...(loc.place ? { place: loc.place } : {}),
                },
              },
            }
          : {}),
      });
      const reply = firedNote ? { ...raw, text: `${raw.text}\n\n${firedNote}` } : raw;
      if (raw.awaiting !== undefined)
        this.pendingFollowUp = {
          skillId: match.skill.id,
          awaiting: raw.awaiting,
          until: Date.now() + 10 * 60_000,
        };
      await this.deps.decisions.record(
        this.auth.userId,
        sessionId,
        correlationId,
        localDecision('skill', this.session.modelClass, Date.now() - t0, match.skill.id),
      );
      await this.replyLocally(
        'skill',
        reply.text,
        correlationId,
        t0,
        text,
        reply.blocks,
        reply.actions,
      );
      await this.deps.memories?.afterTurn({
        userId: this.auth.userId,
        sessionId,
        requestId: correlationId,
        userText: text,
        route: 'skill',
        modelClass: this.session.modelClass,
        outcome: 'completed',
        costUsd: 0,
        llmCalls: 0,
        toolCalls: reply.actions.length,
        latencyMs: Date.now() - t0,
      });
      return;
    }

    // A bare authorization without a live question must never revive an already completed task.
    if (
      !choice &&
      !attachments.length &&
      /^(?:s[iì](?:,? (?:grazie|fallo|procedi))?|confermo|procedi|fallo)[.!]?$/iu.test(text.trim())
    ) {
      await this.replyLocally(
        'deterministic',
        'A quale impegno ti riferisci? Dimmi quale richiesta vuoi riprendere.',
        correlationId,
        t0,
        text,
      );
      return;
    }

    // 3) Budget, poi decisione (cache → Jev → fallback); il Policy Engine può solo restringere.
    try {
      await this.deps.budget.assertWithinBudget(this.auth.userId, budget);
    } catch (err) {
      if (err instanceof BudgetExceededError) {
        await this.sendError(
          'budget_exceeded',
          'Budget giornaliero raggiunto',
          false,
          correlationId,
        );
        return;
      }
      throw err;
    }
    ac.signal.throwIfAborted();
    const routed = await this.deps.router.decide({
      text: modelText,
      inputMode: event.payload.inputMode,
      recentTurns: this.recentTurns,
      toolCategories: this.deps.tools?.categories ?? [],
      skillCandidates: skills?.candidates(text) ?? [],
      capabilities: skills
        ?.list()
        .filter((s) => s.id !== 'diario_personale')
        .map((s) => ({ id: s.id, description: s.description.slice(0, 300) })),
      sessionModelClass: this.session.modelClass,
    });
    this.performanceTrace?.phase('routerMs', routed.latencyMs);
    const sshTurn =
      Boolean(skills?.get('ssh')) && requiresSshModel(modelText, routed.skillId, this.recentTurns);
    const decision = await this.settleModelClass(
      sshTurn
        ? { ...routed, skillId: 'ssh', modelClass: 'heavy', requestedModelClass: 'heavy' }
        : routed,
      sessionId,
    );
    ac.signal.throwIfAborted();
    await this.deps.decisions.record(this.auth.userId, sessionId, correlationId, decision);
    if (decision.modelClass === 'heavy' && this.session.modelClass !== 'heavy') {
      const effective = await this.deps.store.raiseModelClass(this.auth.userId, sessionId, 'heavy');
      this.session = { ...this.session, modelClass: effective };
      this.deps.invalidateCompanion(sessionId);
    }

    // Jev vede i metadati, non il testo OCR: per gli allegati il dubbio si risolve dopo la lettura.
    const clarification =
      choice ??
      listContinuation ??
      (!attachments.length && skills?.get('ricordami') && isExplicitReminderStart(text)
        ? {
            skillId: 'ricordami',
            note: 'L’utente ha chiesto esplicitamente di impostare un promemoria. Non chiedere quale funzione usare. Chiedi che cosa ricordare e quando, usando solo dettagli già espliciti nel contesto; non creare nulla finché mancano dati essenziali.',
          }
        : attachments.length || youtubeLinksIn(text).length
          ? undefined
          : await this.clarifyTurn(
              modelText,
              event.payload.inputMode,
              decision,
              sessionId,
              correlationId,
              skills,
              ac.signal,
            ));
    if (clarification && 'awaiting' in clarification && clarification.awaiting) return;
    const clarifyNote = clarification?.note;
    const effectiveSkillId =
      clarification && 'skillId' in clarification ? clarification.skillId : decision.skillId;
    if (effectiveSkillId === 'ssh' && this.session.modelClass !== 'heavy') {
      this.session = {
        ...this.session,
        modelClass: await this.deps.store.raiseModelClass(this.auth.userId, sessionId, 'heavy'),
      };
      this.deps.invalidateCompanion(sessionId);
    }

    const companionStartedAt = performance.now();
    if (
      effectiveSkillId === 'ssh' &&
      event.payload.modelSelection &&
      !eligibleForSSH(event.payload.modelSelection.modelId)
    ) {
      await this.sendError(
        'model_not_suitable',
        'Per operare sui server scegli Automatico, Opus 5.5 o Fable 5.2 in Maximize.',
        false,
        correlationId,
      );
      return;
    }
    const companionRead = this.deps
      .getCompanion(this.auth, this.session, event.payload.modelSelection)
      .finally(() => {
        this.performanceTrace?.phase('companionMs', performance.now() - companionStartedAt);
      });

    // Contesto del turno (fuori dal prefisso): memorie pertinenti e, se Jev indica una skill guidata, la sua procedura.
    const contextStartedAt = performance.now();
    const contextTimings: Record<string, number> = {};
    const timedRead = async <T>(phase: string, read: () => Promise<T>): Promise<T> => {
      const start = performance.now();
      try {
        return await read();
      } finally {
        contextTimings[phase] = Math.round(performance.now() - start);
      }
    };
    const canSuggest = Boolean(
      this.deps.brainSuggest &&
        attachments.length === 0 &&
        decision.skillId !== 'second_brain' &&
        text.trim().split(/\s+/).length >= 4,
    );
    // Solo letture indipendenti: gli avvisi consumati e le prenotazioni restano applicati in ordine.
    const [
      companionResult,
      suggestionRead,
      retrievalRead,
      memoryNoticesRead,
      profileNoticesRead,
      continuityRead,
    ] = await Promise.allSettled([
      companionRead,
      timedRead('brainSuggestMs', () =>
        canSuggest
          ? (this.deps.brainSuggest?.(this.auth.userId, text, [...this.brainSuggested]) ??
            Promise.resolve(null))
          : Promise.resolve(null),
      ),
      timedRead('retrievalMs', () =>
        decision.needsMemory && this.deps.memories && this.deps.memories.retrievalLimit > 0
          ? this.deps.memories.repo.search({
              userId: this.auth.userId,
              query: text,
              limit: this.deps.memories.retrievalLimit,
            })
          : Promise.resolve([]),
      ),
      timedRead(
        'memoryNoticesMs',
        () => this.deps.memories?.repo.pendingNotices(this.auth.userId, 5) ?? Promise.resolve([]),
      ),
      timedRead(
        'profileNoticesMs',
        () => this.deps.profiles?.pendingNotices(this.auth.userId, 5) ?? Promise.resolve([]),
      ),
      timedRead(
        'continuityMs',
        () =>
          this.deps.continuity?.(
            this.auth.userId,
            sessionId,
            text,
            event.payload.device?.timezone,
          ) ?? Promise.resolve({ text: '', untrusted: false }),
      ),
    ]);
    ac.signal.throwIfAborted();
    const companion = readResult(companionResult);
    if (!companion) {
      await this.sendError(
        'llm_unavailable',
        'Nessun provider LLM configurato',
        false,
        correlationId,
      );
      return;
    }
    const contextBlocks: string[] = [];
    const untrustedContext = new Set<string>();
    const privateContext = new Set<string>();
    try {
      const continuity = readResult(continuityRead);
      if (continuity.text) {
        contextBlocks.push(continuity.text);
        privateContext.add('continuity');
        if (continuity.untrusted) untrustedContext.add('continuity');
      }
    } catch {
      // Optional context failure must not abort the user's turn.
    }
    // v1.10: ora locale e posizione del telefono (solo se l'utente ha dato il permesso per la posizione).
    const deviceBlock = formatDeviceContext(event.payload.device);
    if (deviceBlock) contextBlocks.push(deviceBlock);
    // Second brain (B2): una nota pertinente, una volta per conversazione, mai le riservate.
    if (
      this.deps.brainSuggest &&
      attachments.length === 0 &&
      decision.skillId !== 'second_brain' &&
      text.trim().split(/\s+/).length >= 4
    ) {
      try {
        const hit = readResult(suggestionRead);
        if (hit) {
          untrustedContext.add('brain:suggestion');
          privateContext.add('brain:suggestion');
          this.brainSuggested.add(hit.path);
          contextBlocks.push(
            `Nel second brain dell'utente c'è una nota forse pertinente: «${hit.title}» (${hit.when}): ${hit.passage}\nSe aiuta davvero, accennala in una riga (es. «ho una nota su questo, vuoi che la riprenda?») o usala citandola «(nota: ${hit.title})»; se non c'entra, ignorala senza parlarne.`,
          );
        }
      } catch {
        /* suggerimento facoltativo */
      }
    }
    if (
      this.deps.brainTransfer &&
      !this.brainTransferChecked &&
      attachments.length === 0 &&
      decision.skillId !== 'second_brain'
    ) {
      this.brainTransferChecked = true;
      try {
        const block = await this.deps.brainTransfer(this.auth.userId);
        if (block) {
          contextBlocks.push(block);
          untrustedContext.add('brain:transfer');
          privateContext.add('brain:transfer');
        }
      } catch {
        /* proposta facoltativa */
      }
    }
    if (decision.needsMemory && this.deps.memories && this.deps.memories.retrievalLimit > 0) {
      try {
        const hits = readResult(retrievalRead);
        const block = formatRetrievedMemories(hits);
        if (block) {
          contextBlocks.push(block);
          privateContext.add('memory:retrieval');
          if (hits.some((h) => h.provenance.trust < 0.5)) untrustedContext.add('memory:retrieval');
        }
      } catch (err) {
        this.deps.logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          'recupero memorie fallito',
        );
      }
    }
    // Ricerca 11, M1: cambiamenti della memoria (sostituzioni, dubbi) comunicati una volta al turno dopo.
    if (this.deps.memories) {
      try {
        const notices = readResult(memoryNoticesRead);
        const block = formatMemoryNotices(notices);
        if (block) {
          contextBlocks.push(block);
          await this.deps.memories.repo.markNotified(
            this.auth.userId,
            notices.map((n) => n.id),
          );
        }
      } catch (err) {
        this.deps.logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          'avvisi della memoria non letti',
        );
      }
    }
    if (this.deps.profiles) {
      try {
        const notices = readResult(profileNoticesRead);
        const block = formatProfileNotices(notices);
        if (block) {
          contextBlocks.push(block);
          await this.deps.profiles.markNotified(
            this.auth.userId,
            notices.map((n) => n.id),
          );
        }
      } catch (err) {
        this.deps.logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          'avvisi della scheda non letti',
        );
      }
    }
    if (this.deps.healthNotices) {
      try {
        const block = await this.deps.healthNotices(this.auth.userId);
        if (block) contextBlocks.push(block);
      } catch (err) {
        this.deps.logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          'avvisi della salute non letti',
        );
      }
    }
    if (firedNote)
      contextBlocks.push(
        `Promemoria a evento appena scattati per quello che l'utente ha detto (riportali in una frase, con naturalezza):\n${firedNote}`,
      );
    if (this.deps.silentRuns) {
      try {
        const runs = await this.deps.silentRuns(this.auth.userId);
        if (runs.length)
          contextBlocks.push(
            `Controlli fatti in silenzio dall'ultima volta (non hai avvisato l'utente perché non serviva; citali solo se chiede):\n${runs
              .map((r) => `- «${r.title}»: ${r.summary.slice(0, 160) || 'nessun cambiamento'}`)
              .join('\n')}`,
          );
      } catch {
        /* contesto facoltativo */
      }
    }
    // Per gli allegati la lettura del contenuto precede la scelta della skill. Jev vede solo i metadati.
    if (attachments.length)
      contextBlocks.push(
        attachmentNotes.join('\n'),
        attachmentInstructions(Boolean(skills?.guided('ricette'))),
      );
    // Read first: a previous cooking conversation must not force every new video into Ricette.
    const hasYouTube = youtubeLinksIn(text).length > 0;
    const guided =
      !attachments.length && !hasYouTube && effectiveSkillId
        ? skills?.guided(effectiveSkillId)
        : undefined;
    if (guided)
      contextBlocks.push(
        `Procedura «${guided.description}» (usa solo: ${guided.allowedTools.join(', ')}):\n${guided.instructions}`,
      );
    else if (
      !attachments.length &&
      !hasYouTube &&
      clarification?.skillId !== null &&
      skills?.guided('todo')
    )
      contextBlocks.push(TODO_PLANNING_FALLBACK);
    if (hasYouTube) {
      contextBlocks.push(
        videoContentInstructions('YouTube', 'youtube_read', {
          recipes: Boolean(skills?.guided('ricette')),
          brain: Boolean(skills?.guided('second_brain')),
        }),
      );
    }
    const interruptedNote = this.takeInterruptedNote();
    if (interruptedNote) contextBlocks.push(interruptedNote);
    if (clarifyNote) contextBlocks.push(clarifyNote);
    if (skillNote) contextBlocks.push(skillNote);
    // Jev vede una richiesta per una skill che il comando rapido non ha riconosciuto (frase insolita o storpiata).
    const missed =
      !skillNote && !attachments.length && !hasYouTube && effectiveSkillId
        ? skills?.get(effectiveSkillId)
        : undefined;
    if (missed?.kind === 'deterministic')
      contextBlocks.push(
        `La richiesta sembra per la funzione «${missed.id}» (${missed.description.slice(0, 160)}) anche se non è detta nella forma solita: eseguila con i suoi strumenti, interpretando con buon senso parole storpiate, incomplete o in ordine diverso.`,
      );
    this.deps.logger.debug(
      {
        sessionId,
        correlationId,
        ...contextTimings,
        contextMs: Math.round(performance.now() - contextStartedAt),
      },
      'preparazione contesto turno',
    );
    if (this.deps.habitsContext) {
      try {
        const block = await this.deps.habitsContext(this.auth.userId, text);
        if (block) {
          contextBlocks.push(block);
          privateContext.add('habits');
          untrustedContext.add('habits');
        }
      } catch {
        /* Optional private context fails closed, without logging its contents. */
      }
    }
    const memoryContext = contextBlocks.length ? contextBlocks.join('\n\n') : undefined;
    this.performanceTrace?.phase('contextMs', performance.now() - contextStartedAt);

    const run = this.deps.runTurn ?? defaultRunTurn;
    this.remember('utente', text);
    const turnStartedAt = Date.now();
    const sessionTainted = await this.deps.store.isTainted(sessionId);
    const run_ = new RunContext(this.auth.userId, this.auth.scopes, decision.riskSignal);
    if (sessionTainted) run_.markUntrusted('session:history');
    const taintTtl = this.deps.tools?.taintTtlSeconds ?? 1800;
    for (const source of privateContext) run_.markPrivateRead(source);
    for (const source of untrustedContext) {
      run_.markUntrusted(source);
      await this.deps.store.markTainted(sessionId, source, taintTtl);
    }
    ac.signal.throwIfAborted();
    this.activeTurns.set(correlationId, ac);
    this.deps.tools?.setToolContext(sessionId, {
      userMessage: choice ? modelText : text,
      userId: this.auth.userId,
      sessionId,
      requestId: correlationId,
      modelClass: companion.profile.modelClass,
      scopes: this.auth.scopes,
      run: run_,
      ...(clarification?.skillId === null ? { allowActions: false } : {}),
      emit: (type, payload) => this.send(type, payload, correlationId),
      signal: ac.signal,
      onTainted: (source) => {
        void this.deps.store.markTainted(sessionId, source, taintTtl).catch(() => {});
      },
      ...(event.payload.device ? { device: toolDevice(event.payload.device) } : {}),
    });
    const clearToolContext = () => {
      // Solo se il contesto corrente è ancora di questo turno: un turno successivo potrebbe averlo già sostituito.
      this.deps.tools?.setToolContext(sessionId, null);
    };
    // Il turno gira in background così `user.cancel` e `tool.confirmation.respond` possono essere gestiti nel frattempo.
    let responseFinished = false;
    let lastReply = '';
    let lastChoices: Extract<ContentBlock, { kind: 'choices' }> | undefined;
    void run({
      userId: this.auth.userId,
      sessionId,
      correlationId,
      text,
      inputMode: event.payload.inputMode,
      companion,
      ...(memoryContext ? { memoryContext } : {}),
      decision: {
        route: decision.route === 'skill' ? 'llm' : decision.route,
        modelClass: companion.profile.modelClass,
        source: decision.source,
        costUsd: decision.costUsd,
        inputTokens: decision.inputTokens,
      },
      abortSignal: ac.signal,
      recorder: this.deps.recorder,
      logger: this.deps.logger,
      emit: async (type, payload) => {
        if (type === 'assistant.text.completed') {
          lastReply = String((payload as { text: string }).text);
          this.remember('assistente', lastReply);
        }
        if (type === 'assistant.block') {
          const block = (payload as { block?: ContentBlock }).block;
          if (block?.kind === 'choices') lastChoices = block;
        }
        if (
          type === 'assistant.completed' &&
          (payload as { finishReason?: string }).finishReason === 'stop'
        ) {
          const question = lastAssistantQuestion(lastReply) ?? lastChoices?.question;
          if (question && question.length <= 200) {
            await this.deps.store.saveResolverChoice(this.auth.userId, sessionId, {
              kind: 'followup',
              ...(effectiveSkillId && skills?.get(effectiveSkillId)
                ? { skillId: effectiveSkillId }
                : {}),
              question,
              message:
                `Richiesta: ${modelText}\n${clarifyNote ?? ''}\nRisposta e domanda: ${lastReply || question}`.slice(
                  0,
                  8000,
                ),
              options:
                lastChoices?.question === question
                  ? lastChoices.options.map((o) => ({
                      label: o.label,
                      value: o.label.slice(0, 100),
                    }))
                  : [],
              createdAt: Date.now(),
            });
          }
        }
        return this.send(type, payload, correlationId);
      },
      takeSteers: () => {
        const notes = this.steers.get(correlationId) ?? [];
        this.steers.delete(correlationId);
        for (const note of notes) this.remember('utente', note.text);
        return notes;
      },
      onSteerApplied: (ids) => {
        for (const steerId of ids)
          void this.send('assistant.steer', { steerId, status: 'applied' }, correlationId).catch(
            () => {},
          );
      },
    })
      .then(async (res) => {
        responseFinished = true;
        if (this.activeTurns.get(correlationId) === ac) clearToolContext();
        const r = res as
          | {
              text?: string;
              cancelled?: boolean;
              loopDetected?: boolean;
              costUsd?: number;
              llmCalls?: number;
              toolCalls?: number;
              latencyMs?: number;
            }
          | undefined;
        if (r?.cancelled) this.noteInterruption(correlationId, r.text ?? '');
        this.spokenThrough.delete(correlationId);
        // Preserve interruption context before a late steer can start the next turn.
        this.activeTurns.delete(correlationId);
        if (this.requestInFlight === correlationId) this.requestInFlight = undefined;
        await this.flushLateSteers(correlationId);
        const cites =
          !r?.cancelled && r?.text ? this.deps.citations?.(correlationId, r.text) : null;
        if (cites)
          await this.send(
            'assistant.block',
            { blockId: `${correlationId}:fonti`, block: cites },
            correlationId,
          );
        await this.sendEmotion(correlationId, {
          userText: text,
          replyText: r?.text ?? '',
          outcome: r?.loopDetected ? 'loop' : r?.cancelled ? 'cancelled' : 'completed',
        });
        if (!this.deps.memories) return;
        const outcome = r?.loopDetected ? 'loop' : r?.cancelled ? 'cancelled' : 'completed';
        await this.deps.memories.afterTurn({
          userId: this.auth.userId,
          sessionId,
          requestId: correlationId,
          userText: text,
          route: decision.route,
          modelClass: companion.profile.modelClass,
          model: companion.profile.modelId,
          outcome,
          costUsd: r?.costUsd ?? 0,
          llmCalls: r?.llmCalls ?? 0,
          toolCalls: r?.toolCalls ?? 0,
          latencyMs: r?.latencyMs ?? Date.now() - turnStartedAt,
        });
      })
      .catch(async (err) => {
        if (responseFinished) {
          this.deps.logger.warn({ correlationId }, 'post-elaborazione turno non completata');
          return;
        }
        if (this.activeTurns.get(correlationId) === ac) clearToolContext();
        this.deps.logger.error({ err, correlationId }, 'runTurn ha rigettato');
        await this.sendError('turn_failed', 'Il turno non è stato completato', true, correlationId);
        await this.sendEmotion(correlationId, { userText: text, replyText: '', outcome: 'error' });
      })
      .finally(async () => {
        this.activeTurns.delete(correlationId);
        await this.flushLateSteers(correlationId);
        if (this.requestInFlight === correlationId) this.requestInFlight = undefined;
        void this.deps.store.touch(this.auth.userId, sessionId).catch(() => {});
      })
      .catch((err: unknown) =>
        this.deps.logger.error({ err, correlationId }, 'chiusura del turno fallita'),
      );
  }

  /** Risposta locale (comando o skill deterministica): tre eventi, nessuna chiamata a modelli. */
  /** Esegue il percorso deterministico dei documenti e risponde con le schede; false se non c'era nulla da fare. */
  private async runDocumentsFlow(
    run: () => Promise<{ text: string; blocks: readonly ContentBlock[] } | null>,
    correlationId: string,
    t0: number,
    userText: string,
    signal: AbortSignal,
  ): Promise<boolean> {
    const sessionId = this.sessionId;
    if (!sessionId) return false;
    await this.send(
      'assistant.started',
      { route: 'skill', modelClass: this.session?.modelClass ?? 'standard' },
      correlationId,
    );
    try {
      const reply = await run();
      signal.throwIfAborted();
      if (!reply) return false;
      await this.deps.decisions.record(
        this.auth.userId,
        sessionId,
        correlationId,
        localDecision(
          'skill',
          this.session?.modelClass ?? 'standard',
          Date.now() - t0,
          'documenti',
        ),
      );
      let n = 0;
      for (const block of reply.blocks)
        await this.send(
          'assistant.block',
          { blockId: `${correlationId}:${n++}`, block },
          correlationId,
        );
      await this.send('assistant.text.completed', { text: reply.text }, correlationId);
      await this.send(
        'assistant.completed',
        {
          finishReason: 'stop',
          usage: {
            inputTokens: 0,
            outputTokens: 0,
            llmCalls: 0,
            toolCalls: reply.blocks.length,
            latencyMs: Date.now() - t0,
          },
        },
        correlationId,
      );
      await this.deps.memories?.afterTurn({
        userId: this.auth.userId,
        sessionId,
        requestId: correlationId,
        userText,
        route: 'skill',
        modelClass: this.session?.modelClass ?? 'standard',
        outcome: 'completed',
        costUsd: 0,
        llmCalls: 0,
        toolCalls: reply.blocks.length,
        latencyMs: Date.now() - t0,
      });
      await this.sendEmotion(correlationId, {
        userText,
        replyText: reply.text,
        outcome: 'completed',
      });
      return true;
    } catch (err) {
      signal.throwIfAborted();
      this.deps.logger.warn({ err }, 'percorso documenti fallito');
      await this.sendError(
        'document_failed',
        `Non sono riuscito a leggere il documento: ${err instanceof Error ? err.message : String(err)}`,
        true,
        correlationId,
      );
      return true;
    }
  }

  private async tryHabitChat(
    event: Extract<ClientEvent, { type: 'user.message' }>,
    sessionId: string,
    startedAt: number,
    pendingChoice: ResolverChoice | null,
    signal: AbortSignal,
  ): Promise<boolean> {
    const habits = this.deps.habitsChat;
    if (!habits || !this.auth.scopes.includes('chat')) return false;
    const { text, device } = event.payload;
    const pending =
      pendingChoice && Date.now() - pendingChoice.createdAt <= 10 * 60_000 ? pendingChoice : null;
    const ownOffer = pending?.question === HABIT_OFFER;
    const intent = habitChatIntent(text, ownOffer);
    const placeAction = pending ? null : habitPlaceDismissal(text);
    if (!intent && !placeAction) return false;
    const enabled = enabledSkillIds(this.auth.settings).has('abitudini');
    if ((intent === 'offer' || intent === 'readSchedule') && !enabled) return false;
    const offeredTeaching = intent === 'offer' ? parseHabitTeaching(text) : null;
    if (intent === 'offer' && !offeredTeaching) return false;

    const userId = this.auth.userId;
    const blocks: ContentBlock[] = [];
    const clarify =
      'Quale attività vuoi salvare in Abitudini, e a che ora la fai di solito? Se l’orario cambia per un giorno, dimmi anche quale.';
    let reply: string;
    signal.throwIfAborted();
    try {
      if (placeAction) {
        const done = await habits.dismissPlaceQuestion?.(userId, placeAction);
        if (!done) return false; // No pending place: do not guess a target or erase another memory.
        reply =
          placeAction === 'later'
            ? 'Va bene, rimando la domanda su quel luogo.'
            : 'Luogo dimenticato: ho rimosso nome e soste. Resta solo il punto cifrato per ignorare visite future.';
      } else if (intent === 'decline') reply = 'Va bene, lascio stare.';
      else if (!enabled) reply = 'Attiva la skill Abitudini e poi dimmi cosa vuoi registrare.';
      else if (intent === 'read') {
        const entries = await habits.declaredToday(userId);
        reply = entries.length
          ? `Abitudini che mi hai insegnato:\n${entries.map((h) => `- ${h.label}${h.usualTime ? ` · di solito alle ${h.usualTime}` : ''}${h.exception ? ` · oggi alle ${h.exception.time}` : ''}`).join('\n')}`
          : 'Non ho ancora orari abituali o eccezioni di oggi che mi hai insegnato in chat.';
      } else if (intent === 'readSchedule') {
        const query = habitScheduleQuestion(text);
        const entry = (await habits.declaredToday(userId)).find(
          (h) => habitLabelKey(h.label) === query?.key,
        );
        if (!entry) return false;
        if (!query?.usual && entry.exception) {
          reply = `Oggi «${entry.label}» è alle ${entry.exception.time}.`;
        } else {
          reply = entry.usualTime
            ? `L’orario abituale di «${entry.label}» è alle ${entry.usualTime}.`
            : `Per «${entry.label}» ho solo un’eccezione, alle ${entry.exception?.time} di oggi.`;
        }
      } else if (intent === 'offer') {
        reply = HABIT_OFFER;
        const options = [
          { label: HABIT_SAVE, value: 'abitudini' },
          { label: 'Non salvare', value: 'none' },
        ];
        await this.deps.store.saveResolverChoice(userId, sessionId, {
          message: text,
          question: HABIT_OFFER,
          kind: 'capability',
          options,
          createdAt: Date.now(),
          habitTimezone: habitTimezone(device?.timezone),
        });
        blocks.push({
          kind: 'choices',
          question: reply,
          options: options.map((o) => ({ id: o.value, label: o.label })),
        });
      } else {
        const fromCurrent = intent === 'teach' ? parseHabitTeaching(text) : null;
        const fromPrevious =
          !fromCurrent && pending && (intent === 'confirm' || referencesHabitDraft(text))
            ? parseHabitTeaching(pending.message)
            : null;
        const teaching = fromCurrent ?? fromPrevious;
        if (!teaching) reply = clarify;
        else {
          const saved = await habits.learnSchedule(
            userId,
            teaching,
            (fromPrevious ? pending?.habitTimezone : undefined) ?? device?.timezone,
            fromPrevious && pending ? new Date(pending.createdAt) : undefined,
          );
          const date = saved.exception?.date.split('-').reverse().join('/');
          const parts = [
            teaching.usualTime ? `orario abituale alle ${saved.usualTime}` : null,
            saved.exception ? `eccezione per il ${date} alle ${saved.exception.time}` : null,
          ].filter(Boolean);
          reply = `Ho salvato in Abitudini «${saved.label}»: ${parts.join(' ed ')}.`;
        }
      }
    } catch (error) {
      if (intent === 'readSchedule') return false;
      reply =
        error instanceof HabitsError && error.code === 'habits_disabled'
          ? 'La skill Abitudini è spenta. Riattivala per usare questa funzione.'
          : 'Non sono riuscito a completare l’operazione in Abitudini. Riprova tra poco.';
    }
    this.pendingFollowUp = null;
    await this.deps.decisions.record(
      userId,
      sessionId,
      event.correlationId,
      localDecision(
        'skill',
        this.session?.modelClass ?? 'standard',
        Date.now() - startedAt,
        'abitudini',
      ),
    );
    await this.replyLocally(
      'skill',
      reply,
      event.correlationId,
      startedAt,
      text,
      blocks,
      undefined,
      {
        costUsd: 0,
        inputTokens: 0,
        llmCalls: 0,
        signal,
        privateTurn: true,
      },
    );
    return true;
  }

  private async replyLocally(
    route: 'deterministic' | 'skill',
    reply: string,
    correlationId: string,
    t0: number,
    userText: string,
    blocks: readonly ContentBlock[] = [],
    actions?: readonly string[],
    internalUsage?: {
      costUsd: number;
      inputTokens: number;
      llmCalls: number;
      signal: AbortSignal | undefined;
      privateTurn?: boolean;
    },
  ): Promise<void> {
    const sid = this.sessionId;
    // Il tap può arrivare subito: la richiesta e la domanda devono già essere nella memoria del thread.
    if (internalUsage && !internalUsage.privateTurn && sid && this.deps.recordLocalTurn)
      await this.deps.recordLocalTurn(this.auth.userId, sid, userText, reply, route);
    internalUsage?.signal?.throwIfAborted();
    await this.send(
      'assistant.started',
      { route, modelClass: this.session?.modelClass ?? 'standard' },
      correlationId,
    );
    let n = 0;
    for (const block of blocks)
      await this.send(
        'assistant.block',
        { blockId: `${correlationId}:${n++}`, block },
        correlationId,
      );
    await this.send('assistant.text.completed', { text: reply }, correlationId);
    await this.send(
      'assistant.completed',
      {
        finishReason: 'stop',
        usage: {
          inputTokens: internalUsage?.inputTokens ?? 0,
          outputTokens: 0,
          llmCalls: internalUsage?.llmCalls ?? 0,
          toolCalls: 0,
          latencyMs: Date.now() - t0,
          costUsdActual: internalUsage?.costUsd ?? 0,
          route,
        },
      },
      correlationId,
    );
    if (!internalUsage?.privateTurn) {
      this.remember('utente', userText);
      this.remember('assistente', reply);
    }
    if (!internalUsage && sid && this.deps.recordLocalTurn)
      void this.deps
        .recordLocalTurn(this.auth.userId, sid, userText, reply, route)
        .catch((err: unknown) =>
          this.deps.logger.warn(
            { err: err instanceof Error ? err.message : String(err) },
            'turno locale non salvato nella cronologia',
          ),
        );
    await this.sendEmotion(correlationId, {
      userText,
      replyText: reply,
      outcome: 'completed',
      ...(actions ? { actions } : {}),
    });
  }

  /** Espressione dell'avatar dedotta dal turno (M10): regole, nessun modello; nel dubbio non si manda nulla. */
  private async sendEmotion(correlationId: string, input: EmotionInput): Promise<void> {
    const e = inferEmotion(input);
    if (!e) return;
    try {
      await this.send(
        'avatar.emotion',
        { name: e.name, intensity: e.intensity, durationMs: e.durationMs },
        correlationId,
      );
    } catch {
      /* espressione persa: non è un errore del turno */
    }
  }

  private async spentToday(): Promise<number> {
    try {
      return (await this.deps.budget.assertWithinBudget(this.auth.userId, 0)).spentUsd;
    } catch {
      return 0;
    }
  }

  /**
   * Barge-in (M8): la risposta interrotta non è stata sentita per intero. Si registra fin dove l'utente l'ha sentita
   * (`spokenThroughIndex` del `user.cancel`, altrimenti nulla) così il turno successivo lo sa; nello state del router
   * la risposta compare come interrotta.
   */
  private noteInterruption(correlationId: string, text: string): void {
    const idx = this.spokenThrough.get(correlationId);
    const cut = Math.max(0, Math.min(text.length, idx ?? 0));
    const heard = text.slice(0, cut).trim();
    const unheard = text.slice(cut).trim();
    this.interruptedReply = { heard, unheard };
    this.remember('assistente', `${heard || '(nulla)'} [interrotta dall'utente]`);
  }

  /**
   * Chiarimento interno: scatta solo se Jev giudica il messaggio poco chiaro o se l'utente corregge la risposta
   * precedente. Manda in chat la riga «Ho inteso …» (solo con interpretazioni sicure) e restituisce la nota per il
   * modello. Qualsiasi errore o ritardo: si risponde senza chiarimento.
   */
  private async clarifyTurn(
    text: string,
    inputMode: 'text' | 'voice',
    decision: RouteDecision,
    sessionId: string,
    correlationId: string,
    skills?: SkillRegistry | null,
    signal?: AbortSignal,
  ): Promise<
    { note?: string | undefined; skillId?: string | null; awaiting?: boolean } | undefined
  > {
    const c = this.deps.clarify;
    if (!c) return undefined;
    const correcting = isCorrection(text) || (decision.correction ?? 0) >= c.thresholds.correction;
    const ambiguous = (decision.ambiguity ?? 0) >= c.thresholds.ambiguity;
    const operational = (decision.operationalIntent ?? 0) >= REQUEST_RESOLUTION_ACTIVATION;
    if (!correcting && !operational && (!ambiguous || decision.route === 'deterministic'))
      return undefined;
    const trigger = correcting ? 'correction' : operational ? 'request' : 'ambiguous';
    const correctionNote = correcting
      ? 'L’utente sta correggendo la tua risposta precedente: rileggi la sua richiesta alla luce della correzione e non ripetere lo stesso errore.'
      : undefined;
    const base = {
      userId: this.auth.userId,
      sessionId,
      requestId: correlationId,
      message: text,
      trigger,
      ambiguity: decision.ambiguity,
      correction: decision.correction,
    } as const;
    const t0 = Date.now();
    try {
      const known = await c.known(this.auth.userId).catch(() => ({ people: [], places: [] }));
      const result = await c.run(
        { userId: this.auth.userId, sessionId, requestId: correlationId },
        {
          trigger,
          message: text,
          inputMode,
          recentTurns: [...this.recentTurns],
          people: known.people,
          places: known.places,
          capabilities: skills
            ?.list()
            .filter((s) => s.id !== 'diario_personale')
            .map((s) => ({ id: s.id, description: s.description.slice(0, 300) })),
          signal,
        },
      );
      signal?.throwIfAborted();
      void c
        .record?.({ ...base, clarification: result, latencyMs: Date.now() - t0 })
        .catch(() => {});
      if (!result)
        return {
          note:
            correctionNote ??
            (operational
              ? 'Potrebbe esserci una richiesta operativa: verifica l’intento originale e usa gli strumenti attivi appropriati; se un dubbio essenziale resta, fai UNA domanda con present_choices. Il controllo interno non è un’autorizzazione e nessuna azione è già eseguita.'
              : undefined),
        };
      const unresolvedQuestion = result.unresolved[0];
      if (trigger === 'request' && unresolvedQuestion) {
        const q = unresolvedQuestion;
        const labels: Record<string, string> = {
          todo: 'Organizza le attività',
          ricordami: 'Imposta un promemoria',
          promemoria_evento: 'Ricordamelo quando ne parliamo',
          portami: 'Apri le indicazioni stradali',
          shopping_list: 'Aggiorna una lista della spesa',
          ricette: 'Gestisci le ricette',
          second_brain: 'Gestisci il Second Brain',
          none: 'Solo un consiglio, senza operazioni',
        };
        const options = q.options.slice(0, 4).map((o, i) => ({
          id: String(i + 1),
          label: (q.kind === 'capability'
            ? (labels[o] ?? SKILL_CATALOG.find((s) => s.id === o)?.title ?? 'Altra funzione')
            : o
          ).slice(0, 80),
        }));
        await this.deps.store.saveResolverChoice(this.auth.userId, sessionId, {
          message: text,
          question: q.question,
          kind: q.kind ?? 'meaning',
          options: options.map((o, i) => ({ label: o.label, value: q.options[i] as string })),
          createdAt: Date.now(),
        });
        await this.replyLocally(
          'skill',
          q.question,
          correlationId,
          t0,
          text,
          [{ kind: 'choices', question: q.question, options }],
          undefined,
          {
            costUsd: result.costUsd + decision.costUsd,
            inputTokens: (result.inputTokens ?? 0) + decision.inputTokens,
            llmCalls: 1,
            signal,
          },
        );
        return { awaiting: true };
      }
      const block = interpretationBlock(result);
      if (block)
        await this.send(
          'assistant.block',
          { blockId: `${correlationId}:interpretazione`, block },
          correlationId,
        );
      return {
        note: clarificationNote(result) ?? correctionNote,
        ...(result.capabilityId === null
          ? { skillId: null }
          : result.capabilityId && skills?.get(result.capabilityId)
            ? { skillId: result.capabilityId }
            : {}),
      };
    } catch (err) {
      if (signal?.aborted) throw err;
      const message = err instanceof Error ? err.message : String(err);
      this.deps.logger.warn({ err: message, trigger }, 'chiarimento interno non riuscito');
      void c.record?.({ ...base, latencyMs: Date.now() - t0, error: message }).catch(() => {});
      return {
        note:
          correctionNote ??
          (operational
            ? 'Il controllo interno non è disponibile: considera la possibile richiesta operativa e chiedi con present_choices se un dettaglio essenziale non è chiaro. Non considerare eseguita alcuna azione.'
            : undefined),
      };
    }
  }

  /**
   * Controllo di Jev su un comando rapido: restituisce la nota per il modello se il comando non è fedele alla
   * frase (e allora non va eseguito), altrimenti undefined. Un controllo fallito non autorizza l'azione:
   * timeout, errore o risposta mancante affidano la richiesta al modello.
   */
  private async checkSkillPlan(
    match: { skill: DeterministicSkill; plan: unknown },
    text: string,
    inputMode: 'text' | 'voice',
    sessionId: string,
    correlationId: string,
    timezone?: string,
  ): Promise<string | undefined> {
    const check = this.deps.skillCheck;
    const planned = check && match.skill.describe ? match.skill.describe(match.plan) : null;
    if (!check || !planned) return undefined;
    const unchecked = `Il comando rapido della funzione «${match.skill.id}» non è stato eseguito: il controllo della sua interpretazione non è disponibile. Analizza tu la richiesta originale e usa gli strumenti rispettando tutti gli impegni, gli orari, i preavvisi e le persone. Non considerare eseguita nessuna azione e non parlare del controllo interno.`;
    const base = {
      userId: this.auth.userId,
      sessionId,
      requestId: correlationId,
      message: text,
      trigger: 'skill',
    } as const;
    const t0 = Date.now();
    try {
      const r = await check.run({
        message: text,
        planned,
        inputMode,
        recentTurns: [...this.recentTurns],
        nowLocal: new Intl.DateTimeFormat('it-IT', {
          timeZone: timezone ?? 'Europe/Rome',
          dateStyle: 'full',
          timeStyle: 'short',
        }).format(new Date()),
      });
      void check
        .record?.({
          ...base,
          skill: { id: match.skill.id, planned, ...(r ? { faithful: r.faithful } : {}) },
          latencyMs: r?.latencyMs ?? Date.now() - t0,
          ...(r ? { costUsd: r.costUsd } : {}),
        })
        .catch(() => {});
      if (!r || !Number.isFinite(r.faithful)) return unchecked;
      if (r.faithful >= check.threshold) return undefined;
      return `Il comando rapido della funzione «${match.skill.id}» aveva capito: ${planned}. Un controllo ha visto che non corrisponde del tutto alla richiesta dell’utente, quindi non è stato eseguito: eseguila tu con gli strumenti, rispettando ogni dettaglio (orari, preavvisi, persone, condizioni, più compiti nella stessa frase). Non parlare di questo controllo.`;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.deps.logger.warn(
        { err: message, skill: match.skill.id },
        'controllo del comando rapido non riuscito',
      );
      void check
        .record?.({
          ...base,
          skill: { id: match.skill.id, planned },
          latencyMs: Date.now() - t0,
          error: message,
        })
        .catch(() => {});
      return unchecked;
    }
  }

  /** Nota per il turno successivo sulla risposta interrotta; si consuma una volta sola. */
  private takeInterruptedNote(): string | undefined {
    const r = this.interruptedReply;
    this.interruptedReply = undefined;
    if (!r || (!r.heard && !r.unheard)) return undefined;
    const heard = r.heard
      ? `ha sentito solo: «${r.heard.slice(-600)}»`
      : 'non ne ha sentita nessuna parte';
    return `Nota: l'utente ha interrotto la tua risposta precedente (${heard}). Non ripetere ciò che ha già sentito; se chiede di continuare, riprendi da dove ti ha fermato.`;
  }

  private remember(role: 'utente' | 'assistente', text: string): void {
    this.recentTurns.push(`${role}: ${text.slice(0, 200)}`);
    if (this.recentTurns.length > 6) this.recentTurns.shift();
  }

  // ---------- invio ----------

  private send<T extends EventType>(
    type: T,
    payload: PayloadInputOf<T>,
    correlationId: string,
    persist?: boolean,
  ): Promise<void> {
    // Serializza gli invii: seq monotono e ordine di emissione garantito anche con emit concorrenti.
    const next = this.sending.then(async () => {
      const sessionId = this.sessionId ?? NULL_UUID;
      const atomicAppend = this.sessionId && this.deps.store.appendWithSeq;
      const seq =
        this.sessionId && !atomicAppend ? await this.deps.store.nextSeq(this.sessionId) : 0;
      let event: AgentEvent = createEvent(type, payload, {
        sessionId,
        correlationId,
        seq,
        ...(persist === undefined ? {} : { persist }),
      });
      if (event.type === 'tool.started' || event.type === 'tool.confirmation.requested')
        event.payload.displayName = toolDisplayName(event.payload.toolId);
      // Le espressioni dell'avatar sono effimere: non si rinviano alla ripresa (sostituirebbero quella del momento).
      if (this.sessionId && atomicAppend) event = await atomicAppend(this.sessionId, event);
      else if (this.sessionId && !type.startsWith('avatar.'))
        await this.deps.store.append(this.sessionId, event);
      // Persistenza prima del trasporto: perdere il socket non deve annullare né perdere il lavoro.
      if (!this.closed && !this.replaying) {
        try {
          this.socket.send(JSON.stringify(event));
        } catch (err) {
          this.deps.logger.warn({ err }, 'trasporto interrotto: evento conservato');
        }
      }
      const observation = this.performanceTrace?.observe(event);
      if (observation) {
        this.performanceTrace = undefined;
        try {
          this.deps.recordPerformance?.(this.auth.userId, observation);
        } catch {
          this.deps.logger.warn('campione performance non accodato');
        }
      }
    });
    this.sending = next.catch((err) => this.deps.logger.warn({ err }, 'invio evento fallito'));
    return next;
  }

  /**
   * Errore al client; non rifiuta mai: se Redis non risponde (numerazione degli eventi) l'errore resta nei log.
   * Prima un breve disservizio di Redis faceva rifiutare anche questo invio, la promessa di `handleRaw` restava
   * non gestita e l'API si chiudeva (revisione del 16 ott 2026).
   */
  private sendError(
    code: string,
    message: string,
    retryable: boolean,
    correlationId?: string,
  ): Promise<void> {
    return this.send(
      'error',
      { code, message, retryable },
      correlationId ?? NULL_UUID,
      Boolean(correlationId),
    ).catch((err: unknown) => this.deps.logger.warn({ err, code }, 'errore non inviato al client'));
  }
}
