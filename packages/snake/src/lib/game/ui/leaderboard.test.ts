import { describe, expect, it } from 'vitest';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import { buildLeaderboard } from './leaderboard';

const players: Player[] = [
    { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
    { slotIndex: 1, name: 'B', color: '#0f0', isAI: false },
    { slotIndex: 2, name: 'C', color: '#00f', isAI: false }
];

describe('buildLeaderboard', () => {
    it('sorts by roundWins then peakWidths', () => {
        const state = createInitialState('sn-lb', players, {
            boardPreset: 'small',
            snakeThickness: 10,
            totalRounds: 1
        });
        state.roundWins = { 0: 1, 1: 2, 2: 1 };
        state.peakLength = { 0: 50, 1: 20, 2: 80 };
        const rows = buildLeaderboard(state);
        expect(rows.map(r => r.slotIndex)).toEqual([1, 2, 0]);
        expect(rows[1]!.peakWidths).toBe(8);
        expect(rows[2]!.peakWidths).toBe(5);
    });
});
