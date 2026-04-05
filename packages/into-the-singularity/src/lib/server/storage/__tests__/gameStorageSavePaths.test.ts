import { describe, it, expect, vi } from 'vitest';
import { saveActiveGame } from '../gameStorageSavePaths';
import type { GameRecord } from '$lib/game/types';
import { RemoteVersionConflictError, VersionConflictError } from '../versionConflict';
import { itsGameRecordKey } from '../gameStorageKeys';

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

        it('throws connection errors when KV fallback is disabled via deps', async () => {
            const err = new Error('fetch failed');
            const remoteStore = {
                saveGame: vi.fn().mockRejectedValue(err),
                removeFromLobbyRegistry: vi.fn()
            };
            const storage = { put: vi.fn(), delete: vi.fn() };
            await expect(
                saveActiveGame(
                    baseDeps({
                        storage,
                        remoteStore: remoteStore as never,
                        isKvFallbackAllowed: () => false
                    }),
                    activeGame()
                )
            ).rejects.toBe(err);
            expect(storage.put).not.toHaveBeenCalled();
        });

        it('writes to KV when DO save fails and deps allow fallback', async () => {
            const err = new Error('econnrefused');
            const remoteStore = {
                saveGame: vi.fn().mockRejectedValue(err),
                removeFromLobbyRegistry: vi.fn()
            };
            const storage = { put: vi.fn(), delete: vi.fn() };
            await saveActiveGame(
                baseDeps({
                    storage,
                    remoteStore: remoteStore as never,
                    isKvFallbackAllowed: () => true
                }),
                activeGame()
            );
            expect(storage.put).toHaveBeenCalledWith(
                itsGameRecordKey('g-active'),
                expect.objectContaining({ gameId: 'g-active', status: 'ACTIVE' })
            );
        });
    });
});
