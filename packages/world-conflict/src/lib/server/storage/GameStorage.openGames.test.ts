import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { GameRecord, OpenGamesList } from './types';

const mockKVData = new Map<string, unknown>();

vi.mock('./KVStorage', () => ({
    KVStorage: class {
        get = vi.fn(async (key: string) => mockKVData.get(key) ?? null);
        put = vi.fn(async (key: string, value: unknown) => {
            mockKVData.set(key, value);
        });
        delete = vi.fn(async (key: string) => {
            mockKVData.delete(key);
        });
    }
}));

vi.mock('multiplayer-framework/shared', async importOriginal => {
    const actual = await importOriginal<typeof import('multiplayer-framework/shared')>();
    return {
        ...actual,
        createWorkerGameRecordStore: () => ({
            saveGame: vi.fn(async (_id: string, game: GameRecord) => game),
            loadGame: vi.fn(async () => null),
            deleteGame: vi.fn(async () => undefined)
        }),
        logger: {
            debug: vi.fn(),
            info: vi.fn(),
            warn: vi.fn(),
            error: vi.fn()
        }
    };
});

vi.mock('./GameCleanup', () => ({
    cleanupOldGames: vi.fn(async () => undefined)
}));

import { GameStorage } from './GameStorage';
import { KVStorage } from './KVStorage';

function pendingGame(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'wc-test',
        status: 'PENDING',
        players: [{ name: 'Host', slotIndex: 0, color: 'blue', isAI: false } as never],
        worldConflictState: {} as never,
        createdAt: 1,
        lastMoveAt: 1,
        currentPlayerSlot: 0,
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open', name: '' },
                { slotIndex: 2, type: 'Open', name: '' },
                { slotIndex: 3, type: 'Off', name: '' }
            ]
        },
        ...overrides
    };
}

describe('GameStorage open games list', () => {
    beforeEach(() => {
        mockKVData.clear();
    });

    it('refreshes open games cache when a PENDING roster changes without status change', async () => {
        const storage = new GameStorage(new KVStorage({} as App.Platform));
        const created = pendingGame();
        await storage.saveGame(created);

        const afterCreate = mockKVData.get('wc_games:open') as OpenGamesList;
        expect(afterCreate.games).toHaveLength(1);
        expect(afterCreate.games[0].playerCount).toBe(1);

        const afterJoin = pendingGame({
            players: [
                { name: 'Host', slotIndex: 0, color: 'blue', isAI: false } as never,
                { name: 'Joiner', slotIndex: 1, color: 'red', isAI: false } as never
            ],
            pendingConfiguration: {
                playerSlots: [
                    { slotIndex: 0, type: 'Set', name: 'Host' },
                    { slotIndex: 1, type: 'Set', name: 'Joiner' },
                    { slotIndex: 2, type: 'Open', name: '' },
                    { slotIndex: 3, type: 'Off', name: '' }
                ]
            },
            lastMoveAt: 2
        });
        await storage.saveGame(afterJoin);

        const open = mockKVData.get('wc_games:open') as OpenGamesList;
        expect(open.games).toHaveLength(1);
        expect(open.games[0].playerCount).toBe(2);
        expect(open.games[0].players?.map(p => p.name)).toEqual(['Host', 'Joiner']);
        expect(open.games[0].pendingConfiguration?.playerSlots[1].type).toBe('Set');
    });

    it('removes from open games when PENDING becomes ACTIVE', async () => {
        const storage = new GameStorage(new KVStorage({} as App.Platform));
        await storage.saveGame(pendingGame());
        await storage.saveGame(pendingGame({ status: 'ACTIVE', lastMoveAt: 3 }));

        const open = mockKVData.get('wc_games:open') as OpenGamesList;
        expect(open.games).toHaveLength(0);
    });
});
