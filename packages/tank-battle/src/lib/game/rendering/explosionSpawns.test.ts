import { describe, expect, it } from 'vitest';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/TankBattleStateFactory.js';
import { collectNewEliminationExplosions } from './explosionSpawns';

function createState(): TankBattleState {
    const players = [
        { slotIndex: 0, name: 'Frost', color: '#3b82f6', isAI: true },
        { slotIndex: 1, name: 'Phantom', color: '#a855f7', isAI: true },
        { slotIndex: 2, name: 'Barry', color: '#ef4444', isAI: false }
    ];
    const state = createInitialState('tb-test', 'arena-open', players);
    state.phase = 'playing';
    return state;
}

describe('collectNewEliminationExplosions', () => {
    it('emits explosion when eliminated list gains a new slot', () => {
        const state = createState();
        state.tanks[1]!.x = 123;
        state.tanks[1]!.y = 234;
        state.tanks[1]!.alive = false;
        state.eliminated = [1];

        const seenEliminated = new Set<number>();
        const spawns = collectNewEliminationExplosions(state, seenEliminated);

        expect(spawns).toEqual([{ x: 123, y: 234, color: '#a855f7' }]);
        expect(seenEliminated.has(1)).toBe(true);
    });

    it('does not emit duplicate explosion for already-seen eliminations', () => {
        const state = createState();
        state.tanks[1]!.alive = false;
        state.eliminated = [1];

        const seenEliminated = new Set<number>([1]);
        const spawns = collectNewEliminationExplosions(state, seenEliminated);

        expect(spawns).toEqual([]);
    });

    it('handles snapshots where tank was already dead before elimination was observed', () => {
        const state = createState();
        state.tanks[1]!.x = 320;
        state.tanks[1]!.y = 180;
        state.tanks[1]!.alive = false;
        state.eliminated = [0, 1];

        const seenEliminated = new Set<number>([0]);
        const spawns = collectNewEliminationExplosions(state, seenEliminated);

        expect(spawns).toEqual([{ x: 320, y: 180, color: '#a855f7' }]);
    });
});
