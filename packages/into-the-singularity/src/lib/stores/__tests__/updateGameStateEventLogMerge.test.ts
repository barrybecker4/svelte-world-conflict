import { describe, it, expect, beforeEach } from 'vitest';
import { get } from 'svelte/store';
import { gameState, initializeGameState, updateGameState, clearGameState } from '../gameState';
import { minimalGameState, minimalCompany } from '$lib/game/ai/__tests__/aiTestHelpers';
import { TimeControlImpl } from '$lib/game/time/TimeControl';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';
import type { GameEvent } from '$lib/game/types';

function makeEvent(id: string): GameEvent {
    return {
        id,
        type: 'world_event',
        timestamp: new Date('2035-06-01'),
        title: `T ${id}`,
        description: ''
    };
}

describe('updateGameState eventLog merge', () => {
    beforeEach(() => {
        clearGameState();
    });

    it('dedupes duplicate ids in incoming broadcast tail when merging with longer local log', () => {
        const base = minimalGameState();
        base.timeControl = new TimeControlImpl(1);
        base.companies.set('c1', minimalCompany({ id: 'c1' }));
        base.eventLog = [
            makeEvent('e0'),
            makeEvent('e1'),
            makeEvent('e2'),
            makeEvent('e3'),
            makeEvent('e4')
        ];

        initializeGameState(serializeGameState(base), 'p1', 'g1');

        const incoming = minimalGameState();
        incoming.timeControl = new TimeControlImpl(1);
        incoming.companies.set('c1', minimalCompany({ id: 'c1' }));
        incoming.tickCount = 99;
        incoming.eventLog = [makeEvent('new1'), makeEvent('new1'), makeEvent('new2')];

        updateGameState(serializeGameState(incoming), 'p1', 'g1');

        const log = get(gameState)!.eventLog;
        expect(log.filter(e => e.id === 'new1')).toHaveLength(1);
        expect(log.some(e => e.id === 'new2')).toBe(true);
        expect(log.length).toBe(7);
    });
});
