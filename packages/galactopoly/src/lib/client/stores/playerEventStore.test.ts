import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { get } from 'svelte/store';
import {
    addEvent,
    clearEvents,
    hydrateEvents,
    playerEvents
} from '#lib/client/stores/playerEventStore.js';
import type { PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';

function makePayload(id: string, message = id): PlayerEventPayload {
    return {
        id,
        timestamp: 1000,
        playerSlotIndex: 0,
        playerName: 'Ada',
        playerToken: 'rocket',
        eventType: 'buy-property',
        message
    };
}

describe('playerEventStore', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        clearEvents();
    });

    afterEach(() => {
        clearEvents();
        vi.useRealTimers();
    });

    it('hydrateEvents restores history without marking events as new', () => {
        hydrateEvents([makePayload('e1', 'bought Pluto'), makePayload('e2', 'paid rent')]);

        const events = get(playerEvents);
        expect(events).toHaveLength(2);
        expect(events.map(e => e.id)).toEqual(['e1', 'e2']);
        expect(events.every(e => e.isNew === false)).toBe(true);
        expect(events[0]?.message).toBe('bought Pluto');
    });

    it('hydrateEvents replaces any previous store contents', () => {
        addEvent(makePayload('live'));
        hydrateEvents([makePayload('restored')]);

        expect(get(playerEvents).map(e => e.id)).toEqual(['restored']);
    });

    it('addEvent after hydrate still dedupes by id', () => {
        hydrateEvents([makePayload('same')]);
        addEvent(makePayload('same'));
        addEvent(makePayload('fresh'));

        expect(get(playerEvents).map(e => e.id)).toEqual(['fresh', 'same']);
    });
});
