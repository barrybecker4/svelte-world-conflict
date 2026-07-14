import { logger } from '../platform/logger';
import type { CacheStorage } from './cacheStorage';

export type StatsError = {
    timestamp: number;
    type: string;
    message: string;
    gameId?: string;
};

export type BaseDailyGameStats = {
    date: string;
    errors?: StatsError[];
};

export type NamedSeatStatsPlayer = {
    name?: string;
    isAI?: boolean;
};

export type NamedSeatDailyStatsFields = {
    completedGames: number;
    incompleteGames: number;
    gamesStarted: number;
    gamesWithMultipleHumans: number;
    totalHumanPlayers: number;
    totalAiPlayers: number;
    startedPlayerNames: string[];
    uniquePlayerNames: string[];
    errors: StatsError[];
};

export function getTodayDateKey(now = new Date()): string {
    return now.toISOString().split('T')[0];
}

export function getDateKeyNDaysAgo(daysAgo: number, now = new Date()): string {
    const date = new Date(now);
    date.setDate(date.getDate() - daysAgo);
    return date.toISOString().split('T')[0];
}

export function humanPlayersFromGame(game: { players: NamedSeatStatsPlayer[] }): NamedSeatStatsPlayer[] {
    return game.players.filter(p => (p.name?.trim() ?? '') && !p.isAI);
}

export function mergeHumanPlayerNames(
    stats: { startedPlayerNames?: string[]; uniquePlayerNames?: string[] },
    game: { players: NamedSeatStatsPlayer[] },
    field: 'startedPlayerNames' | 'uniquePlayerNames'
): void {
    const namesSet = new Set(stats[field] ?? []);
    for (const player of humanPlayersFromGame(game)) {
        const name = player.name?.trim();
        if (name) namesSet.add(name);
    }
    stats[field] = [...namesSet];
}

export function applyCompletionPlayerStats(
    stats: NamedSeatDailyStatsFields,
    game: { players: NamedSeatStatsPlayer[] }
): void {
    const humans = humanPlayersFromGame(game);
    stats.totalHumanPlayers += humans.length;
    stats.totalAiPlayers += game.players.filter(p => p.isAI).length;
    if (humans.length > 1) {
        stats.gamesWithMultipleHumans++;
    }
    mergeHumanPlayerNames(stats, game, 'uniquePlayerNames');
}

export type CreateDailyGameStatsServiceOptions<TStats extends BaseDailyGameStats, TGame> = {
    keyPrefix: string;
    storage: CacheStorage;
    createEmptyStats: (date: string) => TStats;
    normalizeStats?: (stats: TStats) => void;
    isGameRecord?: (game: unknown) => game is TGame;
    onGameStarted?: (stats: TStats, game: TGame) => void;
    onGameCompleted?: (stats: TStats, game: TGame) => void;
    onPlayersSeen?: (stats: TStats, game: TGame) => void;
};

export type DailyGameStatsService<TStats extends BaseDailyGameStats, TGame> = {
    recordGameStarted(game: TGame): Promise<void>;
    recordGameCompleted(game: TGame): Promise<void>;
    recordPlayersSeen(game: TGame): Promise<void>;
    recordGameAbandoned(gameId: string): Promise<void>;
    recordError(error: Error, gameId?: string): Promise<void>;
    getDailyStats(date: string): Promise<TStats | null>;
    getStatsForLastNDays(n: number): Promise<TStats[]>;
    getRecentStats(days: number): Promise<TStats[]>;
};

/**
 * Shared daily stats lifecycle (KV key prefix, start/complete/abandon/error, date range reads).
 * Games supply empty-stats shape and optional metric hooks.
 */
export function createDailyGameStatsService<TStats extends BaseDailyGameStats, TGame>(
    options: CreateDailyGameStatsServiceOptions<TStats, TGame>
): DailyGameStatsService<TStats, TGame> {
    const {
        keyPrefix,
        storage,
        createEmptyStats,
        normalizeStats,
        isGameRecord,
        onGameStarted,
        onGameCompleted,
        onPlayersSeen
    } = options;

    function getStatsKey(date: string): string {
        return `${keyPrefix}${date}`;
    }

    function normalize(stats: TStats): void {
        stats.errors ??= [];
        normalizeStats?.(stats);
    }

    async function getOrCreateStats(date: string): Promise<TStats> {
        const existing = await storage.get<TStats>(getStatsKey(date));
        if (existing) {
            normalize(existing);
            return existing;
        }
        return createEmptyStats(date);
    }

    async function saveStats(stats: TStats): Promise<void> {
        await storage.put(getStatsKey(stats.date), stats);
    }

    function acceptGame(game: unknown): game is TGame {
        return isGameRecord ? isGameRecord(game) : true;
    }

    async function getDailyStats(date: string): Promise<TStats | null> {
        const stats = await storage.get<TStats>(getStatsKey(date));
        if (!stats) return null;
        normalize(stats);
        return stats;
    }

    async function getStatsForLastNDays(n: number): Promise<TStats[]> {
        const out: TStats[] = [];
        for (let i = n - 1; i >= 0; i--) {
            const date = getDateKeyNDaysAgo(i);
            const stats = await getDailyStats(date);
            out.push(stats ?? createEmptyStats(date));
        }
        return out;
    }

    return {
        async recordGameStarted(game) {
            if (!acceptGame(game)) return;
            try {
                const stats = await getOrCreateStats(getTodayDateKey());
                if (onGameStarted) {
                    onGameStarted(stats, game);
                } else if (
                    'gamesStarted' in stats &&
                    typeof (stats as { gamesStarted: number }).gamesStarted === 'number'
                ) {
                    (stats as { gamesStarted: number }).gamesStarted++;
                }
                await saveStats(stats);
            } catch (e) {
                logger.warn('[DailyGameStatsService] recordGameStarted failed', e);
            }
        },

        async recordGameCompleted(game) {
            if (!acceptGame(game)) return;
            try {
                const stats = await getOrCreateStats(getTodayDateKey());
                if (onGameCompleted) {
                    onGameCompleted(stats, game);
                } else if (
                    'completedGames' in stats &&
                    typeof (stats as { completedGames: number }).completedGames === 'number'
                ) {
                    (stats as { completedGames: number }).completedGames++;
                }
                await saveStats(stats);
            } catch (e) {
                logger.warn('[DailyGameStatsService] recordGameCompleted failed', e);
            }
        },

        async recordPlayersSeen(game) {
            if (!acceptGame(game)) return;
            try {
                const stats = await getOrCreateStats(getTodayDateKey());
                onPlayersSeen?.(stats, game);
                await saveStats(stats);
            } catch (e) {
                logger.warn('[DailyGameStatsService] recordPlayersSeen failed', e);
            }
        },

        async recordGameAbandoned(gameId) {
            try {
                const stats = await getOrCreateStats(getTodayDateKey());
                if (
                    'incompleteGames' in stats &&
                    typeof (stats as { incompleteGames: number }).incompleteGames === 'number'
                ) {
                    (stats as { incompleteGames: number }).incompleteGames++;
                }
                (stats.errors ??= []).push({
                    timestamp: Date.now(),
                    type: 'Abandoned',
                    message: `Abandoned ${gameId}`
                });
                await saveStats(stats);
            } catch (e) {
                logger.warn('[DailyGameStatsService] recordGameAbandoned failed', e);
            }
        },

        async recordError(error, gameId) {
            try {
                const stats = await getOrCreateStats(getTodayDateKey());
                (stats.errors ??= []).push({
                    timestamp: Date.now(),
                    type: error.name || 'Error',
                    message: error.message,
                    gameId
                });
                await saveStats(stats);
            } catch (e) {
                logger.warn('[DailyGameStatsService] recordError failed', e);
            }
        },

        getDailyStats,
        getStatsForLastNDays,
        getRecentStats(days) {
            return getStatsForLastNDays(days);
        }
    };
}
