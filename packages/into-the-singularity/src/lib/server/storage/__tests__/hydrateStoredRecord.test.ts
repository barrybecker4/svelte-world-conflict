import { describe, it, expect, vi, beforeEach } from 'vitest';
import { hydrateStoredRecord } from '../hydrateStoredRecord';

vi.mock('#lib/game/state/gameStateDeserializer.js', () => ({
    deserializeGameState: vi.fn((input: unknown) => ({ deserialized: true, input }))
}));

describe('hydrateStoredRecord', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns record unchanged when no gameState or playerSetups', () => {
        const record = {
            gameId: 'g1',
            status: 'PENDING' as const,
            players: [],
            createdAt: 100,
            lastUpdateAt: 200
        } as Parameters<typeof hydrateStoredRecord>[0];
        const result = hydrateStoredRecord(record);
        expect(result).toBe(record);
        expect(result.gameId).toBe('g1');
    });

    it('converts playerSetups from plain object to Map', () => {
        const record = {
            gameId: 'g1',
            status: 'PENDING' as const,
            players: [],
            createdAt: 100,
            lastUpdateAt: 200,
            playerSetups: { 0: { name: 'A' }, 1: { name: 'B' } } as Record<number, unknown>
        };
        const result = hydrateStoredRecord(record);
        expect(result.playerSetups).toBeInstanceOf(Map);
        expect((result.playerSetups as Map<number, unknown>).get(0)).toEqual({ name: 'A' });
        expect((result.playerSetups as Map<number, unknown>).get(1)).toEqual({ name: 'B' });
    });

    it('leaves playerSetups as Map when already a Map', () => {
        const map = new Map<number, unknown>([[0, { name: 'A' }]]);
        const record = {
            gameId: 'g1',
            status: 'PENDING' as const,
            players: [],
            createdAt: 100,
            lastUpdateAt: 200,
            playerSetups: map
        };
        const result = hydrateStoredRecord(record);
        expect(result.playerSetups).toBe(map);
    });

    it('deserializes gameState when present', async () => {
        const { deserializeGameState } = await import('#lib/game/state/gameStateDeserializer.js');
        const rawState = { currentDate: '2025-01-01', timeControl: { baseRate: 1 } } as unknown;
        const record = {
            gameId: 'g1',
            status: 'ACTIVE' as const,
            players: [],
            createdAt: 100,
            lastUpdateAt: 200,
            gameState: rawState
        };
        const result = hydrateStoredRecord(record);
        expect(deserializeGameState).toHaveBeenCalledWith(rawState);
        expect(result.gameState).toEqual({ deserialized: true, input: rawState });
    });
});
