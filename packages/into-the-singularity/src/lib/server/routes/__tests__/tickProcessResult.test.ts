import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getUpdatedGameAfterTick } from '../tickProcessResult';
import type { GameRecord } from '$lib/game/types';
import type { GameStorage } from '$lib/server/storage/GameStorage';

const processGameTick = vi.fn();

vi.mock('$lib/server/game/loop/GameLoopService', () => ({
    processGameTick: (...args: unknown[]) => processGameTick(...args)
}));

function storageMock(getGame: ReturnType<typeof vi.fn>): GameStorage {
    return { getGame } as unknown as GameStorage;
}

describe('getUpdatedGameAfterTick', () => {
    beforeEach(() => {
        processGameTick.mockReset();
    });

    it('returns record from processGameTick when non-null', async () => {
        const fromTick = { gameId: 'its-1', status: 'ACTIVE' } as GameRecord;
        processGameTick.mockResolvedValue(fromTick);
        const getGame = vi.fn();
        const result = await getUpdatedGameAfterTick('its-1', storageMock(getGame));
        expect(result).toBe(fromTick);
        expect(getGame).not.toHaveBeenCalled();
    });

    it('reloads and returns game when tick is null and storage has COMPLETED', async () => {
        processGameTick.mockResolvedValue(null);
        const completed = { gameId: 'its-1', status: 'COMPLETED' } as GameRecord;
        const getGame = vi.fn().mockResolvedValue(completed);
        const result = await getUpdatedGameAfterTick('its-1', storageMock(getGame));
        expect(result).toBe(completed);
        expect(getGame).toHaveBeenCalledWith('its-1');
    });

    it('returns null when tick is null and game is not COMPLETED', async () => {
        processGameTick.mockResolvedValue(null);
        const active = { gameId: 'its-1', status: 'ACTIVE' } as GameRecord;
        const getGame = vi.fn().mockResolvedValue(active);
        const result = await getUpdatedGameAfterTick('its-1', storageMock(getGame));
        expect(result).toBeNull();
    });

    it('returns null when tick is null and getGame returns null', async () => {
        processGameTick.mockResolvedValue(null);
        const getGame = vi.fn().mockResolvedValue(null);
        const result = await getUpdatedGameAfterTick('its-1', storageMock(getGame));
        expect(result).toBeNull();
    });
});
