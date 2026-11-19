import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state.js';
import { applyPawnMove, applyWall, skipWall } from '#lib/game/rules.js';
import { formatTurnStatus } from './turnStatus';
import type { GameRecord } from '#lib/game/types.js';

const players: GameRecord['players'] = [
    { slotIndex: 0, name: 'Alice', color: '#f59e0b', isAI: false },
    { slotIndex: 1, name: 'Bob', color: '#06b6d4', isAI: false }
];

describe('formatTurnStatus', () => {
    it('describes wall phase for the active player', () => {
        let state = applyPawnMove(createInitialState(), { r: 10, c: 3 }, { r: 9, c: 3 });
        expect(state.phase).toBe('wall');
        expect(formatTurnStatus(state, players, 0)).toContain('Press Escape');
    });

    it('advances to opponent pawn turn after skipping a wall', () => {
        let state = applyPawnMove(createInitialState(), { r: 10, c: 3 }, { r: 9, c: 3 });
        state = skipWall(state);
        expect(state.phase).toBe('pawn');
        expect(state.currentPlayer).toBe(1);
        expect(formatTurnStatus(state, players, 0)).toBe("Bob's turn to move a pawn and place a wall");
        expect(formatTurnStatus(state, players, 0)).not.toContain('places a wall');
    });

    it('advances to opponent pawn turn after a wall is placed', () => {
        let state = applyPawnMove(createInitialState(), { r: 10, c: 3 }, { r: 9, c: 3 });
        state = applyWall(state, { orientation: 'horizontal', r: 0, c: 0 });
        expect(state.phase).toBe('pawn');
        expect(state.currentPlayer).toBe(1);
        expect(formatTurnStatus(state, players, 0)).not.toContain('places a wall');
    });
});
