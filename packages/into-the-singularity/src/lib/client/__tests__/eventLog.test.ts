import { describe, expect, it } from 'vitest';
import type { GameEvent } from '$lib/game/types';
import { resolveWorldEventDescription, appendWorldEventDialogsFromLog } from '../eventLog';

function makeEvent(overrides: Partial<GameEvent> & { id: string; type: GameEvent['type'] }): GameEvent {
    return {
        ...overrides,
        timestamp: new Date('2030-01-01T00:00:00Z'),
        title: 'Event',
        description: ''
    } as GameEvent;
}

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
