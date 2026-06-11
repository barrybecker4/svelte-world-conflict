import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import { resolveGameForHandler } from './resolveGameForHandler';
import type { SessionGameCache } from './gameCache';

function minimalGame(): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'A', color: '#f00' }],
        dnd: {
            scenarioId: 's',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: 0,
        lastUpdateAt: 1
    };
}

describe('resolveGameForHandler', () => {
    it('delegates to gameCache.loadGameForSession', async () => {
        const game = minimalGame();
        const cache = {
            loadGameForSession: vi.fn(async () => game)
        } as unknown as SessionGameCache;
        const result = await resolveGameForHandler(cache, 'g1');
        expect(result).toBe(game);
        expect(cache.loadGameForSession).toHaveBeenCalledWith('g1');
    });
});
