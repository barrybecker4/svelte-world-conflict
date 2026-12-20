import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkerGameRecordStore } from 'multiplayer-framework/shared';
import { POST as create } from '../../routes/api/game/new/+server';
import { GET as lookup } from '../../routes/api/games/code/[code]/+server';
import { GET as snapshot } from '../../routes/api/game/[gameId]/+server';
import { createRematchRecord } from '#lib/game/rematch.js';
import { summaryToOpenGameDisplay, toOpenGameDisplay } from '#lib/lobbyState.js';
import { GameStorage, roomCodes } from './GameStorage';
import { gameRecordToLobbySummary } from './lobby/lobbySummary';
import { WebSocketNotifications } from './WebSocketNotifier';

vi.mock('shared-ui', () => ({ generateShortGameId: () => 'qd-test' }));

function setupPlatform(): App.Platform {
    const records = new Map<string, string>();
    const kv = {
        get: async (key: string) => records.get(key) ?? null,
        put: async (key: string, value: string) => records.set(key, value),
        delete: async (key: string) => records.delete(key)
    };
    return { env: { Q_DAY_KV: kv } } as unknown as App.Platform;
}

async function createRoom() {
    const platform = setupPlatform();
    const request = new Request('http://localhost/api/game/new', {
        method: 'POST',
        body: JSON.stringify({ playerName: 'Host', maxPlayers: 2 })
    });
    const response = await create({ request, platform, locals: {} } as Parameters<typeof create>[0]);
    const find = (code: string) => lookup({ platform, params: { code } });
    return { platform, response, storage: GameStorage.create(platform), find };
}

describe('Q-Day invitations', () => {
    beforeEach(() => {
        vi.spyOn(WorkerGameRecordStore.prototype, 'loadGame').mockResolvedValue(null);
        vi.spyOn(WorkerGameRecordStore.prototype, 'saveGame').mockImplementation(async (_, game) => game);
        vi.spyOn(WorkerGameRecordStore.prototype, 'deleteGame').mockResolvedValue(undefined);
        vi.spyOn(roomCodes, 'assign').mockResolvedValueOnce('ABCD').mockResolvedValue('WXYZ');
        vi.spyOn(roomCodes, 'resolve').mockResolvedValue('qd-test');
        vi.spyOn(roomCodes, 'release').mockResolvedValue(undefined);
        vi.spyOn(WebSocketNotifications, 'lobbyGameCreated').mockResolvedValue(undefined);
    });

    afterEach(() => vi.restoreAllMocks());

    it('publishes the saved code to the host, both lobby paths and the pending snapshot', async () => {
        const { platform, response, storage } = await createRoom();
        expect(await response.json()).toMatchObject({ gameId: 'qd-test', roomCode: 'ABCD' });
        const [row] = await storage.getOpenGames();
        expect(toOpenGameDisplay(row).roomCode).toBe('ABCD');
        const [[notified]] = vi.mocked(WebSocketNotifications.lobbyGameCreated).mock.calls;
        expect(summaryToOpenGameDisplay(gameRecordToLobbySummary(notified)).roomCode).toBe('ABCD');
        const state = await snapshot({
            platform,
            params: { gameId: 'qd-test' },
            url: new URL('http://localhost/api/game/qd-test')
        } as Parameters<typeof snapshot>[0]);
        expect(await state.json()).toMatchObject({ roomCode: 'ABCD' });
    });

    it('distinguishes invalid input, unavailable rooms and registry failures', async () => {
        const { find } = await createRoom();
        expect((await find('ABCD-more')).status).toBe(400);
        expect(roomCodes.resolve).not.toHaveBeenCalled();
        vi.mocked(roomCodes.resolve).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('offline'));
        expect((await find('ABCD')).status).toBe(404);
        expect((await find('ABCD')).status).toBe(503);
    });

    it('only resolves a matching code while the room is pending', async () => {
        const { storage, find } = await createRoom();
        const result = await find(' abcd ');
        expect(await result.json()).toEqual({ gameId: 'qd-test' });
        expect(result.headers.get('Cache-Control')).toBe('no-store');
        expect((await find('WXYZ')).status).toBe(404);

        const game = (await storage.loadGame('qd-test'))!;
        await storage.saveGame(game);
        expect(roomCodes.assign).toHaveBeenCalledTimes(1);
        game.players[1].name = 'Pat';
        game.status = 'ACTIVE';
        await storage.saveGame(game);
        expect(roomCodes.release).toHaveBeenCalledWith('qd-test');
        expect(await storage.loadGame('qd-test')).not.toHaveProperty('roomCode');
        expect((await find('ABCD')).status).toBe(404);
    });

    it('reserves a fresh code for a pending rematch and releases it on deletion', async () => {
        const { storage } = await createRoom();
        const game = (await storage.loadGame('qd-test'))!;
        game.players[1].name = 'Pat';
        const rematch = createRematchRecord({ ...game, status: 'COMPLETED' }, 'qd-next');
        await storage.saveGame(rematch);
        expect(roomCodes.assign).toHaveBeenLastCalledWith('qd-next');
        expect((await storage.loadGame('qd-next'))?.roomCode).toBe('WXYZ');
        await storage.deleteGame('qd-next');
        expect(roomCodes.release).toHaveBeenLastCalledWith('qd-next');
    });
});
