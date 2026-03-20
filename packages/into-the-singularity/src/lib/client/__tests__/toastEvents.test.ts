import { describe, expect, it } from 'vitest';
import type { GameEvent } from '$lib/game/types';
import { getEventsToToast } from '../toastEvents';

function makeEvent(overrides: Partial<GameEvent> & { id: string; type: GameEvent['type'] }): GameEvent {
    return {
        ...overrides,
        timestamp: new Date('2030-01-01T00:00:00Z'),
        title: '',
        description: ''
    } as GameEvent;
}

describe('getEventsToToast', () => {
    it('filters world dialog events and keeps normal world events', () => {
        const events: GameEvent[] = [
            makeEvent({
                id: 'dialog',
                type: 'world_event',
                data: { eventId: 'bitcoin_standard' } as unknown as GameEvent['data']
            }),
            makeEvent({
                id: 'normal',
                type: 'world_event',
                data: { eventId: 'global_announcement' } as unknown as GameEvent['data']
            })
        ];
        const toasts = getEventsToToast(events, null, new Set<string>(), null);
        expect(toasts.map((event) => event.id)).toEqual(['normal']);
    });
});
