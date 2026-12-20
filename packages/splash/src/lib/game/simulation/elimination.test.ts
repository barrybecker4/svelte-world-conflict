import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state/SplashStateFactory.js';
import {
    activePlayers,
    checkMatchEndByElimination,
    isSeatActive
} from '#lib/game/simulation/elimination.js';
import type { Player } from '#lib/game/entities/gameTypes.js';

function players(): Player[] {
    return [
        {
            slotIndex: 0,
            name: 'A',
            color: '#51B8FF',
            isAI: false,
            stealVolume: 0,
            ownDrained: 0
        },
        {
            slotIndex: 1,
            name: 'B',
            color: '#FF6B6B',
            isAI: false,
            stealVolume: 0,
            ownDrained: 0
        },
        {
            slotIndex: 2,
            name: 'AI',
            color: '#7CFF6B',
            isAI: true,
            difficulty: 'easy',
            stealVolume: 0,
            ownDrained: 0
        }
    ];
}

describe('Splash elimination', () => {
    it('treats missing active as still in the match', () => {
        const state = createInitialState('e1', players(), { matchMinutes: 1 });
        delete (state.seats[0] as { active?: boolean }).active;
        expect(isSeatActive(state, 0)).toBe(true);
    });

    it('continues while two or more seats and a human remain', () => {
        const state = createInitialState('e2', players(), { matchMinutes: 1 });
        state.phase = 'playing';
        state.seats[0]!.active = false;
        checkMatchEndByElimination(state);
        expect(state.phase).toBe('playing');
        expect(activePlayers(state).map(p => p.slotIndex)).toEqual([1, 2]);
    });

    it('ends with no humans when every human seat is dropped', () => {
        const state = createInitialState('e3', players(), { matchMinutes: 1 });
        state.phase = 'playing';
        state.seats[0]!.active = false;
        state.seats[1]!.active = false;
        checkMatchEndByElimination(state);
        expect(state.phase).toBe('finished');
        expect(state.winnerSlotIndices).toEqual([]);
    });
});
