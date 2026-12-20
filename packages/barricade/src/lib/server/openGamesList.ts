import type { GameRecord, OpenGameInfo, OpenGamesList } from '#lib/game/types.js';
import type { KVStorage } from './KVStorage';

const OPEN_GAMES_KEY = 'bar_open_games';
export const OPEN_GAME_MAX_AGE_MS = 20 * 60 * 1000;

export function toOpenGameInfo(game: GameRecord): OpenGameInfo {
    return {
        gameId: game.gameId,
        roomCode: game.roomCode,
        status: game.status,
        createdAt: game.createdAt,
        playerCount: game.players.filter(p => p.name).length,
        maxPlayers: 2,
        players: game.players,
        hostSlotIndex: game.hostSlotIndex
    };
}

export async function readOpenGames(kv: KVStorage): Promise<{ recent: OpenGameInfo[]; staleIds: string[] }> {
    const list = await kv.get<OpenGamesList>(OPEN_GAMES_KEY);
    if (!list) return { recent: [], staleIds: [] };
    const now = Date.now();
    const recent: OpenGameInfo[] = [];
    const staleIds: string[] = [];
    for (const g of list.games) {
        if (now - g.createdAt <= OPEN_GAME_MAX_AGE_MS) recent.push(g);
        else staleIds.push(g.gameId);
    }
    return { recent, staleIds };
}

export async function upsertOpenGame(kv: KVStorage, game: GameRecord): Promise<void> {
    if (game.status !== 'PENDING') return;
    const current = (await kv.get<OpenGamesList>(OPEN_GAMES_KEY)) || {
        games: [],
        lastUpdated: Date.now()
    };
    const info = toOpenGameInfo(game);
    const idx = current.games.findIndex(g => g.gameId === game.gameId);
    if (idx >= 0) current.games[idx] = info;
    else current.games.push(info);
    current.lastUpdated = Date.now();
    await kv.put(OPEN_GAMES_KEY, current);
}

export async function removeOpenGame(kv: KVStorage, gameId: string): Promise<void> {
    const current = await kv.get<OpenGamesList>(OPEN_GAMES_KEY);
    if (!current) return;
    current.games = current.games.filter(g => g.gameId !== gameId);
    current.lastUpdated = Date.now();
    await kv.put(OPEN_GAMES_KEY, current);
}
