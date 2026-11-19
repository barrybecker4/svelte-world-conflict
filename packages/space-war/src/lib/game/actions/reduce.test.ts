import { describe, expect, it } from 'vitest';
import { reduceSpaceWar } from '#lib/game/actions/reduce.js';
import { createInitialState } from '#lib/game/state/SpaceWarStateFactory.js';
import type { Player } from '#lib/game/entities/gameTypes.js';

function makePlayers(): Player[] {
    return [
        { slotIndex: 0, name: 'A', color: '#f00', isAI: false, kills: 0, deaths: 0 },
        { slotIndex: 1, name: 'B', color: '#0f0', isAI: true, kills: 0, deaths: 0 }
    ];
}

describe('reduceSpaceWar', () => {
    it('applies rotate action', () => {
        const state = createInitialState('sw-test', makePlayers());
        state.phase = 'playing';
        reduceSpaceWar(state, { type: 'rotate', slotIndex: 0, direction: 'left' });
        expect(state.ships[0]!.control.rotate).toBe('left');
        expect(state.actionSeq).toBe(1);
    });

    it('runs tickFrame simulation', () => {
        const state = createInitialState('sw-test', makePlayers());
        state.phase = 'playing';
        const tickBefore = state.tick;
        reduceSpaceWar(state, { type: 'tickFrame' });
        expect(state.tick).toBe(tickBefore + 1);
    });
});
