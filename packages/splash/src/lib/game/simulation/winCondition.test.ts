import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state/SplashStateFactory.js';
import {
    forfeitWinners,
    resolveWinners,
    sortPlayersByScore
} from '#lib/game/simulation/winCondition.js';
import type { Player } from '#lib/game/entities/gameTypes.js';

function players(overrides: Partial<Player>[] = []): Player[] {
    const base: Player[] = [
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
        }
    ];
    return base.map((p, i) => ({ ...p, ...overrides[i] }));
}

describe('winCondition', () => {
    it('ranks by steal volume then own drained', () => {
        const state = createInitialState('w1', players([
            { stealVolume: 10, ownDrained: 5 },
            { stealVolume: 10, ownDrained: 2 }
        ]));
        expect(resolveWinners(state)).toEqual([1]);
        expect(sortPlayersByScore(state).map(p => p.slotIndex)).toEqual([1, 0]);
    });

    it('returns multiple winners on a draw', () => {
        const state = createInitialState('w2', players([
            { stealVolume: 4, ownDrained: 1 },
            { stealVolume: 4, ownDrained: 1 }
        ]));
        expect(resolveWinners(state).sort()).toEqual([0, 1]);
    });

    it('returns empty for no players', () => {
        const state = createInitialState('w3', []);
        expect(resolveWinners(state)).toEqual([]);
    });

    it('forfeitWinners excludes the resigner', () => {
        const state = createInitialState('w4', players([
            { stealVolume: 100 },
            { stealVolume: 1 }
        ]));
        expect(forfeitWinners(state, 0)).toEqual([1]);
        expect(forfeitWinners(state, 1)).toEqual([0]);
    });
});
