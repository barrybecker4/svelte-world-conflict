import { describe, expect, it } from 'vitest';
import type { GameRecord } from '#lib/game/types.js';
import { gameFromActionResponse } from './actionResponse.js';

function game(gameId: string, moves: number, score = 0): GameRecord {
    return {
        gameId,
        babble: {
            scores: { '0': score },
            moveHistory: Array.from({ length: moves }, (_, at) => ({
                slotIndex: 0,
                kind: 'pass',
                at
            }))
        }
    } as unknown as GameRecord;
}

describe('gameFromActionResponse', () => {
    it('returns the response game so the new score applies with the move', () => {
        const next = game('g1', 2, 12);
        expect(gameFromActionResponse(game('g1', 1), next)).toBe(next);
    });

    it('accepts a response that sync has already caught up to', () => {
        const next = game('g1', 2, 12);
        expect(gameFromActionResponse(game('g1', 2, 12), next)).toBe(next);
    });

    it('ignores a response older than the current state', () => {
        expect(gameFromActionResponse(game('g1', 3), game('g1', 2))).toBeNull();
    });

    it('ignores a response for another game', () => {
        expect(gameFromActionResponse(game('g2', 0), game('g1', 1))).toBeNull();
    });

    it('ignores a missing game', () => {
        expect(gameFromActionResponse(game('g1', 1), undefined)).toBeNull();
        expect(gameFromActionResponse(null, game('g1', 1))).toBeNull();
    });
});
