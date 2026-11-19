import { describe, it, expect, beforeEach } from 'vitest';
import { get } from 'svelte/store';
import { gameState, initializeGameState, updateGameState, clearGameState } from '../gameState';
import { minimalGameState, minimalCompany } from '#lib/game/ai/__tests__/aiTestHelpers.js';
import { TimeControlImpl } from '#lib/game/time/TimeControl.js';
import { serializeGameState } from '#lib/game/state/gameStateSerializer.js';

function serializedSnapshot(tickCount: number) {
    const s = minimalGameState();
    s.timeControl = new TimeControlImpl(1);
    s.companies.set('c1', minimalCompany({ id: 'c1' }));
    s.tickCount = tickCount;
    return serializeGameState(s);
}

describe('updateGameState lastUpdateAt guard', () => {
    beforeEach(() => {
        clearGameState();
    });

    it('applies snapshots with increasing lastUpdateAt', () => {
        initializeGameState(serializedSnapshot(0), 'p1', 'g1');
        updateGameState(serializedSnapshot(1), 'p1', 'g1', { lastUpdateAt: 100 });
        expect(get(gameState)?.tickCount).toBe(1);
        updateGameState(serializedSnapshot(2), 'p1', 'g1', { lastUpdateAt: 200 });
        expect(get(gameState)?.tickCount).toBe(2);
    });

    it('applies older lastUpdateAt when simulation cursor still advances (stale version field)', () => {
        initializeGameState(serializedSnapshot(0), 'p1', 'g1');
        updateGameState(serializedSnapshot(1), 'p1', 'g1', { lastUpdateAt: 200 });
        updateGameState(serializedSnapshot(999), 'p1', 'g1', { lastUpdateAt: 100 });
        expect(get(gameState)?.tickCount).toBe(999);
    });

    it('ignores strictly older lastUpdateAt when tickCount does not advance', () => {
        initializeGameState(serializedSnapshot(0), 'p1', 'g1');
        updateGameState(serializedSnapshot(1), 'p1', 'g1', { lastUpdateAt: 200 });
        updateGameState(serializedSnapshot(1), 'p1', 'g1', { lastUpdateAt: 100 });
        expect(get(gameState)?.tickCount).toBe(1);
    });

    it('applies duplicate same lastUpdateAt when tickCount does not advance (idempotent re-broadcast)', () => {
        initializeGameState(serializedSnapshot(0), 'p1', 'g1');
        updateGameState(serializedSnapshot(1), 'p1', 'g1', { lastUpdateAt: 200 });
        updateGameState(serializedSnapshot(1), 'p1', 'g1', { lastUpdateAt: 200 });
        expect(get(gameState)?.tickCount).toBe(1);
    });

    it('applies same lastUpdateAt when tickCount advances (same version, newer simulation)', () => {
        initializeGameState(serializedSnapshot(0), 'p1', 'g1');
        updateGameState(serializedSnapshot(1), 'p1', 'g1', { lastUpdateAt: 200 });
        updateGameState(serializedSnapshot(2), 'p1', 'g1', { lastUpdateAt: 200 });
        expect(get(gameState)?.tickCount).toBe(2);
    });

    it('applies when lastUpdateAt is lower but forceApply is true (policy_vote vs tick race)', () => {
        initializeGameState(serializedSnapshot(0), 'p1', 'g1');
        updateGameState(serializedSnapshot(1), 'p1', 'g1', { lastUpdateAt: 500 });
        updateGameState(serializedSnapshot(2), 'p1', 'g1', { lastUpdateAt: 100, forceApply: true });
        expect(get(gameState)?.tickCount).toBe(2);
    });

    it('after budget-style apply bumps lastUpdateAt, ignores stale WS with lower lastUpdateAt at same tick', () => {
        initializeGameState(serializedSnapshot(1), 'p1', 'g1');
        updateGameState(serializedSnapshot(1), 'p1', 'g1', { lastUpdateAt: 200 });
        updateGameState(serializedSnapshot(1), 'p1', 'g1', { lastUpdateAt: 400, forceApply: true });
        updateGameState(serializedSnapshot(1), 'p1', 'g1', { lastUpdateAt: 250 });
        expect(get(gameState)?.tickCount).toBe(1);
    });

    it('applies updates without lastUpdateAt meta (local / legacy callers)', () => {
        initializeGameState(serializedSnapshot(0), 'p1', 'g1');
        updateGameState(serializedSnapshot(5), 'p1', 'g1');
        expect(get(gameState)?.tickCount).toBe(5);
    });

    it('ignores newer lastUpdateAt when simulation cursor regresses', () => {
        initializeGameState(serializedSnapshot(0), 'p1', 'g1');
        updateGameState(serializedSnapshot(2), 'p1', 'g1', { lastUpdateAt: 100 });
        updateGameState(serializedSnapshot(1), 'p1', 'g1', { lastUpdateAt: 200 });
        expect(get(gameState)?.tickCount).toBe(2);
    });
});
