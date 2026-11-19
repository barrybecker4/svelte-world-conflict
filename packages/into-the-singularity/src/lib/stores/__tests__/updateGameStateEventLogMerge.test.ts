import { describe, it, expect, beforeEach } from 'vitest';
import { get } from 'svelte/store';
import { gameState, initializeGameState, updateGameState, clearGameState } from '../gameState';
import { minimalGameState, minimalCompany } from '#lib/game/ai/__tests__/aiTestHelpers.js';
import { TimeControlImpl } from '#lib/game/time/TimeControl.js';
import { serializeGameState } from '#lib/game/state/gameStateSerializer.js';
import type { GameEvent } from '#lib/game/types.js';

function makeEvent(id: string): GameEvent {
    return {
        id,
        type: 'world_event',
        timestamp: new Date('2035-06-01'),
        title: `T ${id}`,
        description: ''
    };
}

function stateWithLog(eventLog: GameEvent[], tickCount = 0) {
    const base = minimalGameState();
    base.timeControl = new TimeControlImpl(1);
    base.companies.set('c1', minimalCompany({ id: 'c1' }));
    base.eventLog = eventLog;
    base.tickCount = tickCount;
    return base;
}

describe('updateGameState eventLog merge', () => {
    beforeEach(() => {
        clearGameState();
    });

    it('dedupes duplicate ids in incoming broadcast tail when merging with longer local log', () => {
        const base = stateWithLog([
            makeEvent('e0'),
            makeEvent('e1'),
            makeEvent('e2'),
            makeEvent('e3'),
            makeEvent('e4')
        ]);

        initializeGameState(serializeGameState(base), 'p1', 'g1');

        const incoming = stateWithLog([makeEvent('new1'), makeEvent('new1'), makeEvent('new2')], 99);

        updateGameState(serializeGameState(incoming), 'p1', 'g1');

        const log = get(gameState)!.eventLog;
        expect(log.filter(e => e.id === 'new1')).toHaveLength(1);
        expect(log.some(e => e.id === 'new2')).toBe(true);
        expect(log.length).toBe(7);
    });

    it('equal-length tails union by id — retains rows only in prior snapshot', () => {
        const currLog = [...Array.from({ length: 29 }, (_, i) => makeEvent(`e${i}`)), makeEvent('orphan')];
        const incomingLog = Array.from({ length: 30 }, (_, i) => makeEvent(`e${i + 1}`));

        initializeGameState(serializeGameState(stateWithLog(currLog)), 'p1', 'g1');
        updateGameState(serializeGameState(stateWithLog(incomingLog, 1)), 'p1', 'g1', { lastUpdateAt: 1 });

        const log = get(gameState)!.eventLog;
        expect(log.some(e => e.id === 'orphan')).toBe(true);
        expect(log.some(e => e.id === 'e30')).toBe(true);
        expect(log.some(e => e.id === 'e0')).toBe(true);
    });

    it('lastUpdateAt — ignores stale snapshot and keeps merged eventLog', () => {
        initializeGameState(serializeGameState(stateWithLog([makeEvent('a')])), 'p1', 'g1');
        updateGameState(serializeGameState(stateWithLog([makeEvent('a'), makeEvent('b')])), 'p1', 'g1', {
            lastUpdateAt: 200
        });
        expect(get(gameState)?.eventLog.map(e => e.id)).toEqual(['a', 'b']);

        updateGameState(serializeGameState(stateWithLog([makeEvent('b'), makeEvent('c')])), 'p1', 'g1', {
            lastUpdateAt: 100
        });
        expect(get(gameState)?.eventLog.map(e => e.id)).toEqual(['a', 'b']);
    });

    it('forceApply with lower lastUpdateAt still merges eventLog with current store', () => {
        initializeGameState(serializeGameState(stateWithLog([makeEvent('a'), makeEvent('b')])), 'p1', 'g1');
        updateGameState(
            serializeGameState(stateWithLog([makeEvent('a'), makeEvent('b'), makeEvent('c')])),
            'p1',
            'g1',
            {
                lastUpdateAt: 500
            }
        );
        expect(get(gameState)?.eventLog.map(e => e.id)).toEqual(['a', 'b', 'c']);

        updateGameState(serializeGameState(stateWithLog([makeEvent('c'), makeEvent('d')])), 'p1', 'g1', {
            lastUpdateAt: 100,
            forceApply: true
        });
        const ids = get(gameState)!.eventLog.map(e => e.id);
        expect(ids).toContain('a');
        expect(ids).toContain('b');
        expect(ids).toContain('c');
        expect(ids).toContain('d');
    });

    it('different gameId — does not merge eventLog from previous game', () => {
        initializeGameState(serializeGameState(stateWithLog([makeEvent('g1-only')])), 'p1', 'game-one');
        updateGameState(serializeGameState(stateWithLog([makeEvent('g2-only')])), 'p1', 'game-two');
        expect(get(gameState)?.eventLog.map(e => e.id)).toEqual(['g2-only']);
    });
});
