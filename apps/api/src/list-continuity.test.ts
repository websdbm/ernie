import { randomUUID } from 'node:crypto';
import { type AgentEvent, createEvent, TodoList } from '@ernie/protocol';
import { describe, expect, it } from 'vitest';
import { recentListReference, requestsTaskList } from './list-continuity.js';

const sessionId = randomUUID(),
  id = randomUUID();
const card = (
  kind: 'todo' | 'shopping' = 'todo',
  name = 'Casa',
  seq = 1,
  correlationId = randomUUID(),
  session = sessionId,
): AgentEvent =>
  createEvent(
    'assistant.block',
    {
      blockId: randomUUID(),
      block:
        kind === 'todo'
          ? {
              kind: 'todo_list',
              list: TodoList.parse({
                id,
                name,
                mode: 'simple',
                day: null,
                timezone: 'Europe/Rome',
                revision: 1,
                items: [],
                updatedAt: new Date().toISOString(),
              }),
            }
          : { kind: 'shopping_list', listId: id, name, status: 'active', items: [] },
    },
    { sessionId: session, correlationId, seq },
  );
describe('Continuity of personal lists', () => {
  it('creates task lists as Todo even with shopping among activities', () => {
    expect(requestsTaskList('Fai una nuova lista con le cose da fare')).toBe(true);
    expect(requestsTaskList('Crea una lista di attività, fra cui fare la spesa')).toBe(true);
    expect(requestsTaskList('Crea una lista della spesa chiamata cose da fare')).toBe(false);
    expect(requestsTaskList('Apri la lista delle attività')).toBe(false);
  });
  it('uses the single list just created without classifying it from the contents', () => {
    const text = 'Aggiungi alla lista accendere albero, fare muffin, ordinare cucina';
    expect(recentListReference(text, sessionId, [card()])).toEqual({
      kind: 'todo',
      id,
      name: 'Casa',
    });
    expect(
      recentListReference(text, sessionId, [card('shopping', 'con le cose da fare')])?.kind,
    ).toBe('shopping');
    expect(
      recentListReference('Aggiungi alla lista fare la spesa', sessionId, [card()])?.kind,
    ).toBe('todo');
  });
  it('preserves explicit different names/types and does not guess among two cards', () => {
    const correlationId = randomUUID(),
      cards = [card('todo', 'Casa', 1, correlationId), card('shopping', 'Spesa', 2, correlationId)];
    expect(recentListReference('aggiungi alla lista una voce', sessionId, cards)).toBeUndefined();
    expect(recentListReference('aggiungi alla lista «Casa» una voce', sessionId, cards)?.kind).toBe(
      'todo',
    );
    expect(
      recentListReference('aggiungi alla lista «Viaggi» una voce', sessionId, [card()]),
    ).toBeUndefined();
    expect(
      recentListReference('aggiungi alla lista della spesa una voce', sessionId, [card()]),
    ).toBeUndefined();
    expect(
      recentListReference('rinomina la lista Viaggi in Altro', sessionId, [card()]),
    ).toBeUndefined();
    expect(recentListReference('rinomina questa lista in «Sera»', sessionId, [card()])?.id).toBe(
      id,
    );
  });
  it('does not cross threads, revive stale cards or rewrite unrelated requests', () => {
    const c = card();
    expect(recentListReference('aggiungi alla lista una voce', randomUUID(), [c])).toBeUndefined();
    expect(
      recentListReference('aggiungi alla lista una voce', sessionId, [c], Date.now() + 31 * 60_000),
    ).toBeUndefined();
    for (const t of [
      'ricordami di uscire alle 18',
      'crea una nuova lista',
      'aggiungi una nuova lista',
      'ciao',
    ])
      expect(recentListReference(t, sessionId, [c])).toBeUndefined();
  });
});
