import { describe, it, expect, vi, beforeEach } from 'vitest';
import { toStoredGameRecord } from '../gameRecordSerialization';

vi.mock('#lib/game/state/gameStateSerializer.js', () => ({
    serializeGameState: vi.fn((s: unknown) => ({ serialized: true, source: s }))
}));

function makeGameRecordInput(
    overrides: Partial<Parameters<typeof toStoredGameRecord>[0]> = {}
): Parameters<typeof toStoredGameRecord>[0] {
    return {
        gameId: 'g1',
        status: 'PENDING',
        players: [],
        createdAt: 100,
        lastUpdateAt: 200,
        gameState: null,
        ...overrides
    } as Parameters<typeof toStoredGameRecord>[0];
}

describe('toStoredGameRecord', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('sets lastUpdateAt to game.lastUpdateAt or Date.now()', () => {
        const game = makeGameRecordInput({ lastUpdateAt: 999 });
        const result = toStoredGameRecord(game);
        expect(result.lastUpdateAt).toBe(999);
    });

    it('uses Date.now() when lastUpdateAt is missing', () => {
        const game = makeGameRecordInput({ lastUpdateAt: undefined as never });
        const before = Date.now();
        const result = toStoredGameRecord(game);
        const after = Date.now();
        expect(result.lastUpdateAt).toBeGreaterThanOrEqual(before);
        expect(result.lastUpdateAt).toBeLessThanOrEqual(after);
    });

    it('serializes gameState when present', async () => {
        const { serializeGameState } = await import('#lib/game/state/gameStateSerializer.js');
        const state = { currentDate: new Date() };
        const game = makeGameRecordInput({
            status: 'ACTIVE',
            gameState: state as never
        });
        const result = toStoredGameRecord(game);
        expect(serializeGameState).toHaveBeenCalledWith(state, new Set());
        expect(result.gameState).toEqual({ serialized: true, source: state });
    });

    it('sets gameState to null when absent', () => {
        const game = makeGameRecordInput({ gameState: null });
        const result = toStoredGameRecord(game);
        expect(result.gameState).toBeNull();
    });

    it('converts playerSetups Map to plain object', () => {
        const setups = new Map<number, unknown>([[0, { name: 'A' }]]);
        const game = makeGameRecordInput({ playerSetups: setups as never });
        const result = toStoredGameRecord(game);
        expect(result.playerSetups).toEqual({ 0: { name: 'A' } });
    });

    it('sets playerSetups to undefined when absent', () => {
        const game = makeGameRecordInput();
        const result = toStoredGameRecord(game);
        expect(result.playerSetups).toBeUndefined();
    });
});
