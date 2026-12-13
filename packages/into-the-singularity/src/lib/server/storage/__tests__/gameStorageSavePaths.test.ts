import { describe, it, expect, vi } from 'vitest';
import { saveActiveGame } from '../gameStorageSavePaths';
import type { GameRecord } from '#lib/game/types.js';
import { RemoteVersionConflictError, VersionConflictError } from '../versionConflict';

vi.mock('multiplayer-framework/shared', () => ({
    logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() }
}));

vi.mock('../OpenGamesCache', () => ({
    removeFromOpenGamesCache: vi.fn().mockResolvedValue(undefined),
    updateOpenGamesCache: vi.fn().mockResolvedValue(undefined)
}));

function activeGame(): GameRecord {
    return {
        gameId: 'g-active',
        status: 'ACTIVE',
        players: [],
        createdAt: 1,
        lastUpdateAt: 10,
        gameState: null
    } as GameRecord;
}

function baseDeps(overrides: Partial<Parameters<typeof saveActiveGame>[0]> = {}) {
    return {
        storage: { put: vi.fn(), delete: vi.fn() },
        remoteStore: {
            saveGame: vi.fn(),
            removeFromLobbyRegistry: vi.fn()
        },
        addToActiveRegistry: vi.fn(),
        removeFromActiveRegistry: vi.fn(),
        recordCompleted: vi.fn(),
        ...overrides
    } as Parameters<typeof saveActiveGame>[0];
}

describe('gameStorageSavePaths', () => {
    describe('saveActiveGame', () => {
        it('maps RemoteVersionConflictError to VersionConflictError', async () => {
            const remoteStore = {
                saveGame: vi.fn().mockRejectedValue(new RemoteVersionConflictError('Version conflict', 1, 2)),
                removeFromLobbyRegistry: vi.fn()
            };
            const storage = { put: vi.fn(), delete: vi.fn() };
            await expect(
                saveActiveGame(baseDeps({ storage, remoteStore: remoteStore as never }), activeGame(), 10)
            ).rejects.toBeInstanceOf(VersionConflictError);
        });

        it('throws when DO save fails', async () => {
            const err = new Error('fetch failed');
            const remoteStore = {
                saveGame: vi.fn().mockRejectedValue(err),
                removeFromLobbyRegistry: vi.fn()
            };
            const storage = { put: vi.fn(), delete: vi.fn() };
            await expect(
                saveActiveGame(baseDeps({ storage, remoteStore: remoteStore as never }), activeGame())
            ).rejects.toBe(err);
            expect(storage.put).not.toHaveBeenCalled();
        });

        it('does not fail the save when the KV mirror is rate limited (429)', async () => {
            const remoteStore = {
                saveGame: vi.fn().mockResolvedValue({ lastUpdateAt: 11 }),
                removeFromLobbyRegistry: vi.fn()
            };
            const storage = {
                put: vi.fn().mockRejectedValue(new Error('KV PUT failed: 429 Too Many Requests')),
                delete: vi.fn()
            };
            const game = { ...activeGame(), gameId: 'g-rate-limited' };
            await expect(
                saveActiveGame(baseDeps({ storage, remoteStore: remoteStore as never }), game, 10)
            ).resolves.toBeUndefined();
            expect(game.lastUpdateAt).toBe(11);
        });

        it('throttles the KV mirror write per game', async () => {
            const remoteStore = {
                saveGame: vi.fn().mockResolvedValue({ lastUpdateAt: 11 }),
                removeFromLobbyRegistry: vi.fn()
            };
            const storage = { put: vi.fn(), delete: vi.fn() };
            const deps = baseDeps({ storage, remoteStore: remoteStore as never });
            const game = { ...activeGame(), gameId: 'g-throttled' };
            await saveActiveGame(deps, game, 10);
            await saveActiveGame(deps, game, 11);
            expect(remoteStore.saveGame).toHaveBeenCalledTimes(2);
            expect(storage.put).toHaveBeenCalledTimes(1);
        });
    });
});
