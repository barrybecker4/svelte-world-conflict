import type { OpenGamesList } from '@dnd/game-core/types';
import type { GameRecord, OpenGameInfo } from '#lib/roomTypes.js';
import { ABANDONED_RETENTION_MS } from '@dnd/game-core/game/retention';
import { getScenarioById } from '@dnd/game-core/scenario/scenarios';
import type { KVStorage } from './KVStorage';
import { GAME_PREFIX, OPEN_GAMES_KEY } from './gameStorageConstants';

function openGameInfoFromRecord(game: GameRecord): OpenGameInfo & { hostSlotIndex: number } {
    const scenario = getScenarioById(game.dnd.scenarioId);
    return {
        gameId: game.gameId,
        hostSlotIndex: game.hostSlotIndex,
        roomCode: game.status === 'PENDING' ? game.roomCode : undefined,
        status: game.status,
        createdAt: game.createdAt,
        playerCount: game.players.filter(p => p.name).length,
        maxPlayers: game.maxPlayers,
        scenarioTitle: scenario?.title,
        difficulty: game.dnd.difficulty,
        players: game.players
    };
}

function filterOpenGamesByRetention(games: OpenGameInfo[], now: number): OpenGameInfo[] {
    return games.filter(g => now - g.createdAt <= ABANDONED_RETENTION_MS).sort((a, b) => b.createdAt - a.createdAt);
}

export class OpenGamesIndex {
    constructor(private readonly kv: KVStorage) {}

    async readOpenGames(): Promise<OpenGameInfo[]> {
        const list = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!list) return [];
        return filterOpenGamesByRetention(list.games, Date.now());
    }

    async syncForGame(game: GameRecord): Promise<void> {
        if (game.status === 'PENDING' || game.status === 'PAUSED') {
            await this.upsert(game);
        } else {
            await this.remove(game.gameId);
        }
    }

    async upsert(game: GameRecord): Promise<void> {
        const current = (await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY)) ?? { games: [] };
        const info = openGameInfoFromRecord(game);
        const idx = current.games.findIndex(g => g.gameId === game.gameId);
        if (idx >= 0) current.games[idx] = info;
        else current.games.push(info);
        await this.kv.put(OPEN_GAMES_KEY, current);
    }

    async remove(gameId: string): Promise<void> {
        const current = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!current) return;
        current.games = current.games.filter(g => g.gameId !== gameId);
        await this.kv.put(OPEN_GAMES_KEY, current);
    }

    async pruneStaleEntries(): Promise<void> {
        const current = await this.kv.get<OpenGamesList>(OPEN_GAMES_KEY);
        if (!current) return;
        const now = Date.now();
        const kept = await this.staleFilteredGames(current.games, now);
        if (kept.length === current.games.length) return;
        await this.kv.put(OPEN_GAMES_KEY, { games: kept });
    }

    private async staleFilteredGames(games: OpenGameInfo[], now: number): Promise<OpenGameInfo[]> {
        const kept: OpenGameInfo[] = [];
        for (const info of games) {
            if (now - info.createdAt > ABANDONED_RETENTION_MS) continue;
            const record = await this.kv.get<GameRecord>(`${GAME_PREFIX}${info.gameId}`);
            if (!record) continue;
            kept.push(info);
        }
        return kept;
    }
}
