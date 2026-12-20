import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameStorage, roomCodes, VersionConflictError } from './GameStorage';
import type { GameRecord } from '@dnd/game-core/types';

vi.mock('./SessionWorkerCleanup', () => ({
    SessionWorkerCleanup: {
        deleteGameArtifacts: vi.fn().mockResolvedValue(undefined)
    }
}));

function minimalGame(status: GameRecord['status'] = 'ACTIVE', gameId = 'dnd-save'): GameRecord {
    return {
        gameId,
        status,
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'A', color: '#f00', isAI: false }],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now(),
        lastUpdateAt: 1000
    };
}

type StorageInternals = {
    kv: { put: ReturnType<typeof vi.fn>; delete: ReturnType<typeof vi.fn> };
    remote: { deleteGame: ReturnType<typeof vi.fn>; saveGame: ReturnType<typeof vi.fn> };
    openGames: { syncForGame: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> };
    fetchGame: (gameId: string) => Promise<GameRecord | null>;
    saveGame: GameStorage['saveGame'];
};

function storageInternals(platform: App.Platform = { env: {} } as App.Platform): StorageInternals {
    return GameStorage.create(platform) as unknown as StorageInternals;
}

describe('GameStorage.saveGame status branches', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.spyOn(roomCodes, 'release').mockResolvedValue(undefined);
    });

    it('PENDING writes to KV and syncs open games', async () => {
        const game = minimalGame('PENDING');
        const storage = storageInternals();
        vi.spyOn(roomCodes, 'assign').mockResolvedValue('ABCD');
        vi.spyOn(storage.remote, 'saveGame').mockResolvedValue(undefined);
        const kvPut = vi.spyOn(storage.kv, 'put').mockResolvedValue(undefined);
        const syncSpy = vi.spyOn(storage.openGames, 'syncForGame').mockResolvedValue(undefined);
        vi.spyOn(storage, 'fetchGame').mockResolvedValue(null);

        await storage.saveGame(game);

        expect(kvPut).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ roomCode: 'ABCD' }));
        expect(syncSpy).toHaveBeenCalledWith(game);
    });

    it('COMPLETED deletes remote, KV, and session artifacts', async () => {
        const game = minimalGame('COMPLETED');
        const storage = storageInternals();
        vi.spyOn(storage, 'fetchGame').mockResolvedValue(minimalGame('ACTIVE'));
        const remoteDelete = vi.spyOn(storage.remote, 'deleteGame').mockResolvedValue(undefined);
        const kvDelete = vi.spyOn(storage.kv, 'delete').mockResolvedValue(undefined);
        const removeSpy = vi.spyOn(storage.openGames, 'remove').mockResolvedValue(undefined);
        const { SessionWorkerCleanup } = await import('./SessionWorkerCleanup');

        await storage.saveGame(game);

        expect(remoteDelete).toHaveBeenCalledWith('dnd-save');
        expect(kvDelete).toHaveBeenCalled();
        expect(removeSpy).toHaveBeenCalledWith('dnd-save');
        expect(SessionWorkerCleanup.deleteGameArtifacts).toHaveBeenCalled();
    });

    it('ACTIVE maps remote version conflict to VersionConflictError', async () => {
        const game = minimalGame('ACTIVE');
        const storage = storageInternals();
        vi.spyOn(storage, 'fetchGame').mockResolvedValue(game);
        vi.spyOn(storage.remote, 'saveGame').mockRejectedValue(
            Object.assign(new Error('Version conflict'), { name: 'RemoteVersionConflict' })
        );

        await expect(storage.saveGame(game, 1000)).rejects.toBeInstanceOf(VersionConflictError);
    });
});
