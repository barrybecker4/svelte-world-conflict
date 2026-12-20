import { describe, expect, it, beforeEach } from 'vitest';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
import { KVStorage } from './KVStorage';
import { OpenGamesIndex } from './openGamesIndex';
import { OPEN_GAMES_KEY } from './gameStorageConstants';

describe('OpenGamesIndex', () => {
    let storage: KVStorage;
    let index: OpenGamesIndex;

    beforeEach(() => {
        storage = new KVStorage({ env: {} } as App.Platform);
        index = new OpenGamesIndex(storage);
    });

    it('upserts and reads open games', async () => {
        const game = createNewGameRecord('dnd-open', 'Host', 2, PLAYER_COLORS);
        await index.upsert({ ...game, roomCode: 'ABCD' });
        const games = await index.readOpenGames();
        expect(games).toHaveLength(1);
        expect(games[0]!.gameId).toBe('dnd-open');
        expect(games[0]!.roomCode).toBe('ABCD');
    });

    it('removes games from the index', async () => {
        const game = createNewGameRecord('dnd-open', 'Host', 2, PLAYER_COLORS);
        await index.upsert(game);
        await index.remove('dnd-open');
        expect(await index.readOpenGames()).toEqual([]);
    });

    it('keeps paused adventures listed without advertising a released invitation', async () => {
        const game = createNewGameRecord('dnd-open', 'Host', 2, PLAYER_COLORS);
        await index.syncForGame({ ...game, status: 'PAUSED', roomCode: 'ABCD' });
        const [row] = await index.readOpenGames();
        expect(row.status).toBe('PAUSED');
        expect(row.roomCode).toBeUndefined();
    });

    it('syncForGame removes non-lobby statuses', async () => {
        const game = createNewGameRecord('dnd-open', 'Host', 2, PLAYER_COLORS);
        await index.upsert(game);
        game.status = 'ACTIVE';
        await index.syncForGame(game);
        expect(await index.readOpenGames()).toEqual([]);
    });

    it('pruneStaleEntries drops rows without KV records', async () => {
        await storage.put(OPEN_GAMES_KEY, {
            games: [
                { gameId: 'gone', status: 'PENDING', createdAt: Date.now(), playerCount: 0, maxPlayers: 2, players: [] }
            ]
        });
        await index.pruneStaleEntries();
        const list = await storage.get<{ games: unknown[] }>(OPEN_GAMES_KEY);
        expect(list?.games).toEqual([]);
    });
});
