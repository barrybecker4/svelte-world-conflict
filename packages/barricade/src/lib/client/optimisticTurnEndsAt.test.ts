import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state.js';
import { applyPawnMove, skipWall } from '#lib/game/rules.js';
import { DEFAULT_TURN_SECONDS, PLAYER_COLORS } from '#lib/game/constants.js';
import { optimisticTurnEndsAt } from './optimisticTurnEndsAt';
import type { GameRecord } from '#lib/game/types.js';

const players: GameRecord['players'] = [
    { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0], isAI: false },
    { slotIndex: 1, name: 'Guest', color: PLAYER_COLORS[1], isAI: false }
];

describe('optimisticTurnEndsAt', () => {
    it('leaves the deadline alone when the same seat stays on the clock', () => {
        const prev = createInitialState();
        const next = applyPawnMove(prev, { r: 10, c: 3 }, { r: 9, c: 3 });
        expect(next.phase).toBe('wall');
        expect(next.currentPlayer).toBe(0);
        expect(optimisticTurnEndsAt(prev, next, { turnSeconds: 60, players }, 1000)).toBeUndefined();
    });

    it('arms a fresh deadline when the turn passes to the next human', () => {
        let state = applyPawnMove(createInitialState(), { r: 10, c: 3 }, { r: 9, c: 3 });
        const prev = state;
        state = skipWall(state);
        expect(state.currentPlayer).toBe(1);
        expect(optimisticTurnEndsAt(prev, state, { turnSeconds: 60, players }, 5_000)).toBe(
            5_000 + 60_000
        );
    });

    it('clears the deadline on a win', () => {
        const prev = createInitialState();
        prev.pawns[0][0] = { r: 4, c: 3 };
        const next = applyPawnMove(prev, { r: 4, c: 3 }, { r: 3, c: 3 });
        expect(next.winner).toBe(0);
        expect(optimisticTurnEndsAt(prev, next, { turnSeconds: 60, players }, 1000)).toBeNull();
    });

    it('clears the deadline when the next seat is AI', () => {
        let state = applyPawnMove(createInitialState(), { r: 10, c: 3 }, { r: 9, c: 3 });
        const prev = state;
        state = skipWall(state);
        const withAi: GameRecord['players'] = [
            players[0],
            { ...players[1], isAI: true, aiDifficulty: 'medium' }
        ];
        expect(optimisticTurnEndsAt(prev, state, { turnSeconds: DEFAULT_TURN_SECONDS, players: withAi }, 1000)).toBeNull();
    });
});
