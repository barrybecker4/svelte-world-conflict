import { describe, it, expect } from 'vitest';
import { appendEvent } from '../eventLogUtils';
import { MAX_EVENT_LOG_SIZE } from '$lib/game/constants/gameConstants';
import type { GameState, GameEvent } from '$lib/game/types';

function makeEvent(id: string): GameEvent {
    return {
        id,
        type: 'macro_change',
        timestamp: new Date(),
        title: id,
        description: ''
    };
}

describe('appendEvent', () => {
    it('appends event to log', () => {
        const state = { eventLog: [] as GameEvent[] } as unknown as GameState;
        const event = makeEvent('e1');
        appendEvent(state, event);
        expect(state.eventLog.length).toBe(1);
        expect(state.eventLog[0]).toBe(event);
    });

    it('trims to MAX_EVENT_LOG_SIZE when over limit', () => {
        const state = {
            eventLog: Array.from({ length: MAX_EVENT_LOG_SIZE }, (_, i) => makeEvent(`old-${i}`))
        } as unknown as GameState;
        appendEvent(state, makeEvent('new'));
        expect(state.eventLog.length).toBe(MAX_EVENT_LOG_SIZE);
        expect(state.eventLog[0].id).toBe('old-1');
        expect(state.eventLog[state.eventLog.length - 1].id).toBe('new');
    });
});
