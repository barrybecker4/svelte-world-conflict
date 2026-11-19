import { describe, expect, it } from 'vitest';
import type { ActiveEvent, GameEvent } from '#lib/game/types.js';
import { BITCOIN_EVENTS } from '#lib/game/events/definitions/bitcoinEvents.js';
import {
    resolveWorldEventDescription,
    appendWorldEventDialogsFromLog,
    appendBlackSwanFallbackFromLog,
    appendSingularityFallbackFromLog,
    isEventFromThisGame,
    activeEventFromLogEntry,
    type BlackSwanResultMutable
} from '../eventLog';

function makeEvent(overrides: Partial<GameEvent> & { id: string; type: GameEvent['type'] }): GameEvent {
    return {
        timestamp: new Date('2030-01-01T00:00:00Z'),
        title: 'Event',
        description: '',
        ...overrides
    } as GameEvent;
}

describe('isEventFromThisGame', () => {
    it('treats missing game start as always in-game', () => {
        const t = new Date('2030-06-01T00:00:00Z');
        expect(isEventFromThisGame(t, null)).toBe(true);
    });

    it('treats invalid game start as always in-game (lenient)', () => {
        const t = new Date('2030-06-01T00:00:00Z');
        expect(isEventFromThisGame(t, new Date('invalid'))).toBe(true);
    });

    it('returns false when event is before game start', () => {
        const start = new Date('2030-06-01T00:00:00Z');
        const before = new Date('2030-05-01T00:00:00Z');
        expect(isEventFromThisGame(before, start)).toBe(false);
    });

    it('returns true when event is on or after game start', () => {
        const start = new Date('2030-06-01T00:00:00Z');
        expect(isEventFromThisGame(start, start)).toBe(true);
        expect(isEventFromThisGame(new Date('2030-07-01T00:00:00Z'), start)).toBe(true);
    });
});

describe('resolveWorldEventDescription', () => {
    it('replaces transition date placeholder when cascade trigger exists', () => {
        const result = resolveWorldEventDescription(
            'bitcoin_standard_approaching',
            makeEvent({ id: 'e1', type: 'world_event', description: '' }),
            {
                pendingCascades: [{ eventId: 'bitcoin_standard', triggerDate: new Date('2030-02-10T00:00:00Z') }]
            }
        );
        expect(result).not.toContain('{TRANSITION_DATE}');
    });

    it('accepts ISO string cascade trigger dates', () => {
        const result = resolveWorldEventDescription(
            'bitcoin_standard_approaching',
            makeEvent({ id: 'e1', type: 'world_event', description: '' }),
            {
                pendingCascades: [{ eventId: 'bitcoin_standard', triggerDate: '2030-02-10T00:00:00.000Z' }]
            }
        );
        expect(result).not.toContain('{TRANSITION_DATE}');
    });

    it('returns catalog text for non-approaching bitcoin world event ids', () => {
        const expected = BITCOIN_EVENTS.find(e => e.id === 'bitcoin_standard')?.description ?? '';
        const result = resolveWorldEventDescription(
            'bitcoin_standard',
            makeEvent({ id: 'e2', type: 'world_event', description: 'ignored' }),
            {}
        );
        expect(result).toBe(expected);
    });

    it('uses log description for approaching when it does not contain the placeholder', () => {
        const custom = 'Custom headline without placeholder.';
        const result = resolveWorldEventDescription(
            'bitcoin_standard_approaching',
            makeEvent({ id: 'e3', type: 'world_event', description: custom }),
            {}
        );
        expect(result).toBe(custom);
    });

    it('strips placeholder clause from catalog when cascade date is missing', () => {
        const result = resolveWorldEventDescription(
            'bitcoin_standard_approaching',
            makeEvent({ id: 'e4', type: 'world_event', description: '' }),
            { pendingCascades: [] }
        );
        expect(result).not.toContain('{TRANSITION_DATE}');
        expect(result).toMatch(/one year/i);
    });
});

describe('appendWorldEventDialogsFromLog', () => {
    it('does not append bitcoin standard dialog when macro is not bitcoin', () => {
        const eventLog: GameEvent[] = [
            makeEvent({
                id: 'w1',
                type: 'world_event',
                data: { eventId: 'bitcoin_standard' } as unknown as GameEvent['data']
            })
        ];
        const state = {
            seenWorldEventDialogIds: new Set<string>(),
            seenBlackSwanDialogEventIds: new Set<string>()
        };
        const result = { blackSwanEvents: [] };

        appendWorldEventDialogsFromLog(eventLog, null, { monetaryStandard: 'fiat' }, state, result);
        expect(result.blackSwanEvents).toEqual([]);
    });
});

describe('appendBlackSwanFallbackFromLog', () => {
    function baseState() {
        return {
            seenWorldEventDialogIds: new Set<string>(),
            seenBlackSwanDialogEventIds: new Set<string>()
        };
    }

    it('skips world event dialog ids reserved for appendWorldEventDialogsFromLog', () => {
        const eventLog: GameEvent[] = [
            makeEvent({
                id: 'b1',
                type: 'black_swan',
                data: { eventId: 'bitcoin_standard' } as unknown as GameEvent['data']
            })
        ];
        const result = { blackSwanEvents: [] };
        appendBlackSwanFallbackFromLog(eventLog, null, [], baseState(), result);
        expect(result.blackSwanEvents).toEqual([]);
    });

    it('skips when event id already seen', () => {
        const eventLog: GameEvent[] = [
            makeEvent({
                id: 'b2',
                type: 'black_swan',
                title: 'Flash',
                data: { eventId: 'nation_btc_reserve' } as unknown as GameEvent['data']
            })
        ];
        const state = baseState();
        state.seenBlackSwanDialogEventIds.add('nation_btc_reserve');
        const result = { blackSwanEvents: [] };
        appendBlackSwanFallbackFromLog(eventLog, null, [], state, result);
        expect(result.blackSwanEvents).toEqual([]);
    });

    it('skips when id is already active', () => {
        const eventLog: GameEvent[] = [
            makeEvent({
                id: 'b3',
                type: 'black_swan',
                data: { eventId: 'nation_btc_reserve' } as unknown as GameEvent['data']
            })
        ];
        const active: ActiveEvent[] = [
            {
                id: 'nation_btc_reserve',
                name: 'x',
                description: '',
                startDate: new Date(),
                endDate: null,
                severity: 1,
                appliedEffects: [],
                isGood: false
            }
        ];
        const result = { blackSwanEvents: [] };
        appendBlackSwanFallbackFromLog(eventLog, null, active, baseState(), result);
        expect(result.blackSwanEvents).toEqual([]);
    });

    it('orders by timestamp when input is reversed', () => {
        const early = makeEvent({
            id: 'b-early',
            type: 'black_swan',
            timestamp: new Date('2030-01-01T00:00:00Z'),
            data: { eventId: 'nation_btc_reserve' } as unknown as GameEvent['data']
        });
        const late = makeEvent({
            id: 'b-late',
            type: 'black_swan',
            timestamp: new Date('2030-06-01T00:00:00Z'),
            data: { eventId: 'nation_btc_reserve' } as unknown as GameEvent['data']
        });
        const eventLog: GameEvent[] = [late, early];
        const state = baseState();
        const result: BlackSwanResultMutable = { blackSwanEvents: [] };
        appendBlackSwanFallbackFromLog(eventLog, null, [], state, result);
        expect(result.blackSwanEvents).toHaveLength(1);
        expect(state.seenBlackSwanDialogEventIds.has('nation_btc_reserve')).toBe(true);
        expect(result.blackSwanEvents[0]!.startDate.getTime()).toBe(early.timestamp.getTime());
    });
});

describe('appendSingularityFallbackFromLog', () => {
    function baseState() {
        return {
            seenWorldEventDialogIds: new Set<string>(),
            seenBlackSwanDialogEventIds: new Set<string>()
        };
    }

    it('appends singularity world_event rows', () => {
        const eventLog: GameEvent[] = [
            makeEvent({
                id: 's1',
                type: 'world_event',
                title: 'Near',
                data: { eventId: 'singularity_near' } as unknown as GameEvent['data']
            })
        ];
        const state = baseState();
        const result: BlackSwanResultMutable = { blackSwanEvents: [] };
        appendSingularityFallbackFromLog(eventLog, null, state, result);
        expect(result.blackSwanEvents).toHaveLength(1);
        expect(result.blackSwanEvents[0]!.id).toBe('singularity_near');
        expect(state.seenBlackSwanDialogEventIds.has('singularity_near')).toBe(true);
    });

    it('does not duplicate after seen', () => {
        const eventLog: GameEvent[] = [
            makeEvent({
                id: 's2',
                type: 'world_event',
                data: { eventId: 'singularity' } as unknown as GameEvent['data']
            })
        ];
        const state = baseState();
        state.seenBlackSwanDialogEventIds.add('singularity');
        const result = { blackSwanEvents: [] };
        appendSingularityFallbackFromLog(eventLog, null, state, result);
        expect(result.blackSwanEvents).toEqual([]);
    });

    it('respects gameStartDate', () => {
        const eventLog: GameEvent[] = [
            makeEvent({
                id: 's3',
                type: 'world_event',
                timestamp: new Date('2029-01-01T00:00:00Z'),
                data: { eventId: 'singularity_near' } as unknown as GameEvent['data']
            })
        ];
        const result = { blackSwanEvents: [] };
        appendSingularityFallbackFromLog(eventLog, new Date('2030-01-01T00:00:00Z'), baseState(), result);
        expect(result.blackSwanEvents).toEqual([]);
    });
});

describe('activeEventFromLogEntry', () => {
    it('merges catalog primaryEffects for known event id', () => {
        const logEntry = makeEvent({
            id: 'x1',
            type: 'black_swan',
            title: 'Nation BTC',
            description: 'log desc',
            severity: 2,
            data: { eventId: 'nation_btc_reserve' } as unknown as GameEvent['data']
        });
        const event = activeEventFromLogEntry(logEntry, 'nation_btc_reserve');
        expect(event.id).toBe('nation_btc_reserve');
        expect(event.name).toBe('Nation BTC');
        expect(event.description).toBe('log desc');
        expect(event.appliedEffects.length).toBeGreaterThan(0);
    });

    it('uses defaults when fields are missing', () => {
        const logEntry = makeEvent({
            id: 'x2',
            type: 'black_swan',
            title: undefined as unknown as string,
            description: undefined as unknown as string,
            severity: undefined as unknown as GameEvent['severity'],
            data: { eventId: 'unknown_event_xyz' } as unknown as GameEvent['data']
        });
        const event = activeEventFromLogEntry(logEntry, 'unknown_event_xyz');
        expect(event.name).toBe('Event');
        expect(event.description).toBe('');
        expect(event.severity).toBe(2);
        expect(event.appliedEffects).toEqual([]);
    });
});
