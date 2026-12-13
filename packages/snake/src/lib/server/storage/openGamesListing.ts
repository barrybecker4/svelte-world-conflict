import { logger } from 'multiplayer-framework/shared';
import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { deleteStaleGames } from './deleteStaleGames';
import {
    getOpenGamesCache,
    saveOpenGamesCache,
    OPEN_GAMES_KEY,
    createGameInfo,
    type OpenGamesList
} from './OpenGamesCache';
import type { GameRecord } from './types';
import type { KVStorage } from './KVStorage';

const GAME_KEY_PREFIX = 'sn_game:';

export type OpenGamesStorageDeps = {
    storage: KVStorage;
    loadFromKv: (gameId: string) => Promise<GameRecord | null>;
    deleteGame: (gameId: string) => Promise<void>;
};

export function isGameStale(createdAt: number, staleThreshold: number): boolean {
    return createdAt < staleThreshold;
}

export function filterValidatedOpenGame(
    actualGame: GameRecord | null,
    staleThreshold: number
): { keep: GameRecord } | { stale: string } | { drop: true } {
    if (!actualGame) return { drop: true };
    if (isGameStale(actualGame.createdAt, staleThreshold)) {
        return { stale: actualGame.gameId };
    }
    // Keep full PENDING lobbies visible while waiting for host Start.
    if (actualGame.status !== 'PENDING' || !actualGame.pendingConfiguration?.playerSlots?.length) {
        return { drop: true };
    }
    return { keep: actualGame };
}

export async function getOpenGames(deps: OpenGamesStorageDeps): Promise<GameRecord[]> {
    const staleThreshold = Date.now() - SNAKE_CONSTANTS.STALE_GAME_TIMEOUT_MS;
    const cachedList = await getOpenGamesCache(deps.storage);

    if (cachedList && cachedList.games.length > 0) {
        return getOpenGamesFromCache(deps, cachedList, staleThreshold);
    }

    return getOpenGamesFromFullScan(deps, staleThreshold);
}

async function getOpenGamesFromCache(
    deps: OpenGamesStorageDeps,
    cachedList: OpenGamesList,
    staleThreshold: number
): Promise<GameRecord[]> {
    const validGames: GameRecord[] = [];
    const gamesStillOpen: OpenGamesList['games'] = [];
    const staleGameIds: string[] = [];

    for (const gameInfo of cachedList.games) {
        if (isGameStale(gameInfo.createdAt, staleThreshold)) {
            staleGameIds.push(gameInfo.gameId);
            continue;
        }

        const actualGame = await deps.loadFromKv(gameInfo.gameId);
        const result = filterValidatedOpenGame(actualGame, staleThreshold);

        if ('stale' in result) {
            staleGameIds.push(result.stale);
            continue;
        }
        if ('drop' in result) continue;

        validGames.push(result.keep);
        gamesStillOpen.push(createGameInfo(result.keep));
    }

    await deleteStaleGames(staleGameIds, deps);

    if (gamesStillOpen.length !== cachedList.games.length) {
        await deps.storage.put(OPEN_GAMES_KEY, {
            games: gamesStillOpen,
            lastUpdated: Date.now()
        });
    }

    return validGames;
}

async function getOpenGamesFromFullScan(
    deps: OpenGamesStorageDeps,
    staleThreshold: number
): Promise<GameRecord[]> {
    const result = await deps.storage.list(GAME_KEY_PREFIX);
    const openGames: GameRecord[] = [];
    const staleGameIds: string[] = [];

    for (const key of result.keys) {
        const gameId = key.name.startsWith(GAME_KEY_PREFIX)
            ? key.name.substring(GAME_KEY_PREFIX.length)
            : key.name;

        const game = await deps.loadFromKv(gameId);
        const filtered = filterValidatedOpenGame(game, staleThreshold);

        if ('stale' in filtered) {
            logger.debug(`Game ${filtered.stale} is stale`);
            staleGameIds.push(filtered.stale);
            continue;
        }
        if ('drop' in filtered) continue;

        openGames.push(filtered.keep);
    }

    await deleteStaleGames(staleGameIds, deps);
    await saveOpenGamesCache(openGames, deps.storage);
    return openGames;
}
