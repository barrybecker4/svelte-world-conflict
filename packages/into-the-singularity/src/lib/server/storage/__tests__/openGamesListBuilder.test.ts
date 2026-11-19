import { describe, it, expect, vi } from 'vitest';
import type { GameRecord } from '#lib/game/types.js';
import {
    mergePendingGamesFromDoRegistry,
    mergeOpenGamesFromCache,
    mergeOpenGamesFromList
} from '../openGamesListBuilder';
import { toStoredGameRecord } from '../gameRecordSerialization';
import type { OpenGamesList } from '../OpenGamesCache';
import { itsGameRecordKey } from '../gameStorageKeys';

function pendingRecord(partial: Partial<GameRecord> & Pick<GameRecord, 'gameId'>): GameRecord {
    return {
        status: 'PENDING',
        players: [],
        createdAt: 0,
        lastUpdateAt: 0,
        gameState: null,
        ...partial
    } as GameRecord;
}

describe('openGamesListBuilder', () => {
    describe('mergeOpenGamesFromCache', () => {
        it('does not overwrite an existing row from the DO registry', () => {
            const byGameId = new Map<string, GameRecord>();
            const authoritative = pendingRecord({
                gameId: 'shared',
                players: [{ playerId: 'p1', name: 'DO', isAI: false, joinedAt: 1 } as never],
                createdAt: 100,
                lastUpdateAt: 500
            });
            byGameId.set('shared', authoritative);

            const cached: OpenGamesList = {
                lastUpdated: 999,
                games: [
                    {
                        gameId: 'shared',
                        status: 'PENDING',
                        playerCount: 0,
                        maxPlayers: 4,
                        createdAt: 100,
                        players: [],
                        pendingConfiguration: undefined
                    }
                ]
            };

            mergeOpenGamesFromCache(byGameId, cached);
            expect(byGameId.get('shared')).toBe(authoritative);
            expect(byGameId.get('shared')?.players).toHaveLength(1);
        });

        it('adds cache-only games when not already in the map', () => {
            const byGameId = new Map<string, GameRecord>();
            const cached: OpenGamesList = {
                lastUpdated: 50,
                games: [
                    {
                        gameId: 'cache-only',
                        status: 'PENDING',
                        playerCount: 0,
                        maxPlayers: 4,
                        createdAt: 20,
                        players: [],
                        pendingConfiguration: undefined
                    }
                ]
            };
            mergeOpenGamesFromCache(byGameId, cached);
            expect(byGameId.has('cache-only')).toBe(true);
            expect(byGameId.get('cache-only')?.createdAt).toBe(20);
            expect(byGameId.get('cache-only')?.lastUpdateAt).toBe(50);
        });
    });

    describe('mergeOpenGamesFromList', () => {
        it('fills games from KV keys when not already present', async () => {
            const byGameId = new Map<string, GameRecord>();
            const stored = toStoredGameRecord(pendingRecord({ gameId: 'kv-1', createdAt: 40, lastUpdateAt: 100 }));
            await mergeOpenGamesFromList(byGameId, [{ name: itsGameRecordKey('kv-1') }], async key => {
                expect(key).toBe(itsGameRecordKey('kv-1'));
                return stored;
            });
            expect(byGameId.get('kv-1')?.gameId).toBe('kv-1');
        });

        it('skips keys when the gameId is already in the map', async () => {
            const existing = pendingRecord({ gameId: 'kv-1', createdAt: 1, lastUpdateAt: 1 });
            const byGameId = new Map([['kv-1', existing]]);
            const getStored = vi.fn();
            await mergeOpenGamesFromList(byGameId, [{ name: itsGameRecordKey('kv-1') }], getStored);
            expect(getStored).not.toHaveBeenCalled();
            expect(byGameId.get('kv-1')).toBe(existing);
        });
    });

    describe('mergePendingGamesFromDoRegistry', () => {
        it('loads pending games from registry ids', async () => {
            const remoteStore = {
                loadLobbyRegistry: vi.fn().mockResolvedValue({ gameIds: ['a', 'b'] }),
                loadGame: vi.fn(async (id: string) => pendingRecord({ gameId: id, createdAt: id === 'a' ? 10 : 20 }))
            };
            const byGameId = new Map<string, GameRecord>();
            await mergePendingGamesFromDoRegistry(remoteStore as never, byGameId);
            expect(byGameId.size).toBe(2);
            expect(remoteStore.loadGame).toHaveBeenCalledWith('a');
            expect(remoteStore.loadGame).toHaveBeenCalledWith('b');
        });
    });
});
