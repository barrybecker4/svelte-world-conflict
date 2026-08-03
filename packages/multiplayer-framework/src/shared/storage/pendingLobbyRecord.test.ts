import { describe, expect, it, vi } from 'vitest';
import { persistPendingLobbyRecord } from './pendingLobbyRecord';

describe('persistPendingLobbyRecord', () => {
    it('writes remote then KV and applies lastUpdateAt from remote', async () => {
        const putKv = vi.fn(async () => undefined);
        const saveGame = vi.fn(async (_id: string, game: { lastUpdateAt?: number }) => {
            game.lastUpdateAt = 99;
            return game;
        });
        const game = { gameId: 'g1', lastUpdateAt: 1 };

        await persistPendingLobbyRecord({
            game,
            putKv,
            remote: { saveGame }
        });

        expect(saveGame).toHaveBeenCalledOnce();
        expect(putKv).toHaveBeenCalledWith(game);
        expect(game.lastUpdateAt).toBe(99);
    });

    it('bestEffortRemote continues to KV when remote fails', async () => {
        const putKv = vi.fn(async () => undefined);
        const game = { gameId: 'g1', lastUpdateAt: 1 };

        await persistPendingLobbyRecord({
            game,
            putKv,
            remote: {
                saveGame: async () => {
                    throw new Error('worker down');
                }
            },
            bestEffortRemote: true
        });

        expect(putKv).toHaveBeenCalledWith(game);
    });

    it('rethrows RemoteVersionConflict even with bestEffortRemote', async () => {
        const conflict = new Error('Version conflict');
        conflict.name = 'RemoteVersionConflict';
        const putKv = vi.fn(async () => undefined);

        await expect(
            persistPendingLobbyRecord({
                game: { gameId: 'g1', lastUpdateAt: 1 },
                putKv,
                remote: {
                    saveGame: async () => {
                        throw conflict;
                    }
                },
                bestEffortRemote: true
            })
        ).rejects.toBe(conflict);

        expect(putKv).not.toHaveBeenCalled();
    });
});
