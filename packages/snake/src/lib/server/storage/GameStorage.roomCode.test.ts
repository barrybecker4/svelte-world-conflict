import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRematchRecord } from '#lib/game/rematch.js';
import { createGameRecord } from '#lib/server/gameCreation.js';
import { gameRecordToLobbySummary } from '#lib/server/lobby/lobbySummary.js';
import { GET } from '../../../routes/api/games/code/[code]/+server';
import { GameStorage, roomCodes, type GameRecord } from './GameStorage';

vi.mock('multiplayer-framework/shared', async importOriginal => ({
    ...(await importOriginal<typeof import('multiplayer-framework/shared')>()),
    createWorkerGameRecordStore: () => ({
        loadGame: async () => null,
        saveGame: async (_id: string, game: GameRecord) => game,
        deleteGame: async () => undefined
    })
}));

describe('Snake room codes', () => {
    afterEach(() => vi.restoreAllMocks());

    it('publishes a fresh code for a pending rematch, retains it across saves and releases it on delete', async () => {
        const data = new Map<string, string>();
        const kv = {
            get: async (key: string) => data.get(key) ?? null,
            put: async (key: string, value: string) => data.set(key, value),
            delete: async (key: string) => data.delete(key)
        };
        const platform = { env: { SNAKE_KV: kv } } as unknown as App.Platform;
        const storage = GameStorage.create(platform);
        const source = createGameRecord({
            playerName: 'Host',
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Set', name: 'Peer' }
            ]
        });
        source.status = 'COMPLETED';
        source.roomCode = 'WXYZ';
        const game = createRematchRecord(source, 'sibling');
        vi.spyOn(roomCodes, 'assign').mockResolvedValue('ABCD');
        vi.spyOn(roomCodes, 'resolve').mockResolvedValue(game.gameId);
        vi.spyOn(roomCodes, 'release').mockResolvedValue(undefined);

        await storage.saveGame(game);
        await storage.saveGame(game, game.lastUpdateAt);
        expect(roomCodes.assign).toHaveBeenCalledOnce();
        expect(roomCodes.assign).toHaveBeenCalledWith('sibling');
        expect(gameRecordToLobbySummary(game).roomCode).toBe('ABCD');
        expect((await storage.getOpenGames())[0].roomCode).toBe('ABCD');
        const lookup = () => GET({ params: { code: 'ABCD' }, platform } as Parameters<typeof GET>[0]);
        const response = await lookup();
        expect(await response.json()).toMatchObject({ gameId: 'sibling' });

        await storage.deleteGame(game.gameId);
        expect(roomCodes.release).toHaveBeenCalledWith('sibling');
        expect((await lookup()).status).toBe(404);
    });
});
