import { describe, expect, it } from 'vitest';
import { requireGameRecordWithState } from '../gameLoadResponses';
import type { GameRecord } from '#lib/game/types.js';

describe('requireGameRecordWithState', () => {
    it('returns 404 when game is null', async () => {
        const result = requireGameRecordWithState(null);
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.response.status).toBe(404);
            expect(await result.response.json()).toEqual({ error: 'Game not found' });
        }
    });

    it('returns 500 when game exists but gameState is null', async () => {
        const game = {
            gameId: 'its-1',
            status: 'PENDING',
            players: [],
            gameState: null,
            createdAt: 0,
            lastUpdateAt: 0
        } as GameRecord;
        const result = requireGameRecordWithState(game);
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.response.status).toBe(500);
            expect(await result.response.json()).toEqual({ error: 'Game state not initialized' });
        }
    });

    it('returns ok with same record when gameState is present', () => {
        const game: GameRecord = {
            gameId: 'its-1',
            status: 'ACTIVE',
            players: [],
            gameState: { mock: true } as unknown as GameRecord['gameState'],
            createdAt: 0,
            lastUpdateAt: 0
        };
        const result = requireGameRecordWithState(game);
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.game).toBe(game);
            expect(result.game.gameState).toBe(game.gameState);
        }
    });
});
