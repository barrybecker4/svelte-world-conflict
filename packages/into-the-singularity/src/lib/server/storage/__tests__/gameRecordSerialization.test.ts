import { describe, it, expect, vi, beforeEach } from 'vitest';
import { toStoredGameRecord } from '../gameRecordSerialization';

vi.mock('$lib/game/state/gameStateSerializer', () => ({
    serializeGameState: vi.fn((s: unknown) => ({ serialized: true, source: s }))
}));

describe('toStoredGameRecord', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('sets lastUpdateAt to game.lastUpdateAt or Date.now()', () => {
        const game = {
            gameId: 'g1',
            status: 'PENDING' as const,
            players: [],
            createdAt: 100,
            lastUpdateAt: 999
        };
        const result = toStoredGameRecord(game);
        expect(result.lastUpdateAt).toBe(999);
    });

    it('uses Date.now() when lastUpdateAt is missing', () => {
        const game = {
            gameId: 'g1',
            status: 'PENDING' as const,
            players: [],
            createdAt: 100
        } as Parameters<typeof toStoredGameRecord>[0];
        const before = Date.now();
        const result = toStoredGameRecord(game);
        const after = Date.now();
        expect(result.lastUpdateAt).toBeGreaterThanOrEqual(before);
        expect(result.lastUpdateAt).toBeLessThanOrEqual(after);
    });

    it('serializes gameState when present', async () => {
        const { serializeGameState } = await import('$lib/game/state/gameStateSerializer');
        const state = { currentDate: new Date() };
        const game = {
            gameId: 'g1',
            status: 'ACTIVE' as const,
            players: [],
            createdAt: 100,
            lastUpdateAt: 200,
            gameState: state
        } as Parameters<typeof toStoredGameRecord>[0];
        const result = toStoredGameRecord(game);
        expect(serializeGameState).toHaveBeenCalledWith(state);
        expect(result.gameState).toEqual({ serialized: true, source: state });
    });

    it('sets gameState to null when absent', () => {
        const game = {
            gameId: 'g1',
            status: 'PENDING' as const,
            players: [],
            createdAt: 100,
            lastUpdateAt: 200,
            gameState: null
        } as Parameters<typeof toStoredGameRecord>[0];
        const result = toStoredGameRecord(game);
        expect(result.gameState).toBeNull();
    });

    it('converts playerSetups Map to plain object', () => {
        const setups = new Map<number, unknown>([[0, { name: 'A' }]]);
        const game = {
            gameId: 'g1',
            status: 'PENDING' as const,
            players: [],
            createdAt: 100,
            lastUpdateAt: 200,
            playerSetups: setups
        } as Parameters<typeof toStoredGameRecord>[0];
        const result = toStoredGameRecord(game);
        expect(result.playerSetups).toEqual({ 0: { name: 'A' } });
    });

    it('sets playerSetups to undefined when absent', () => {
        const game = {
            gameId: 'g1',
            status: 'PENDING' as const,
            players: [],
            createdAt: 100,
            lastUpdateAt: 200
        } as Parameters<typeof toStoredGameRecord>[0];
        const result = toStoredGameRecord(game);
        expect(result.playerSetups).toBeUndefined();
    });
});
