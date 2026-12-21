import { KVStorage } from '../KVStorage';
import type { DailyGameStats } from './types';
import type { GameRecord } from '#lib/game/types.js';
import { isCodeCrackerGameRecord } from '#lib/game/guards.js';
import {
    applyCompletionPlayerStats,
    createDailyGameStatsService,
    mergeHumanPlayerNames,
    type DailyGameStatsService
} from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'cc_stats:';
const START_ONLY = { ok: true };

function createEmptyStats(date: string): DailyGameStats {
    return {
        date,
        completedGames: 0,
        incompleteGames: 0,
        gamesStarted: 0,
        gamesWithMultipleHumans: 0,
        totalHumanPlayers: 0,
        totalAiPlayers: 0,
        startedPlayerNames: [],
        uniquePlayerNames: [],
        errors: []
    };
}

function normalizeDailyGameStats(stats: DailyGameStats): void {
    stats.startedPlayerNames ??= [];
    stats.uniquePlayerNames ??= [];
    stats.errors ??= [];
}

function createService(platform: App.Platform): DailyGameStatsService<DailyGameStats, GameRecord | typeof START_ONLY> {
    const kv = new KVStorage(platform);
    return createDailyGameStatsService({
        keyPrefix: STATS_KEY_PREFIX,
        storage: kv,
        createEmptyStats,
        normalizeStats: normalizeDailyGameStats,
        onGameStarted(stats, game) {
            stats.gamesStarted++;
            if (isCodeCrackerGameRecord(game)) {
                mergeHumanPlayerNames(stats, game, 'startedPlayerNames');
            }
        },
        onGameCompleted(stats, game) {
            stats.completedGames++;
            if (isCodeCrackerGameRecord(game)) {
                applyCompletionPlayerStats(stats, game);
            }
        },
        onPlayersSeen(stats, game) {
            if (isCodeCrackerGameRecord(game)) {
                mergeHumanPlayerNames(stats, game, 'startedPlayerNames');
            }
        }
    });
}

export class GameStatsService {
    private readonly inner: DailyGameStatsService<DailyGameStats, GameRecord | typeof START_ONLY>;

    constructor(platform: App.Platform) {
        this.inner = createService(platform);
    }

    static create(platform: App.Platform): GameStatsService {
        return new GameStatsService(platform);
    }

    recordGameStarted(game?: GameRecord) {
        return this.inner.recordGameStarted(game ?? START_ONLY);
    }

    recordGameCompleted(game?: GameRecord) {
        return this.inner.recordGameCompleted(game ?? START_ONLY);
    }

    recordPlayersSeen(game: GameRecord) {
        return this.inner.recordPlayersSeen(game);
    }

    recordError(error: Error, gameId?: string) {
        return this.inner.recordError(error, gameId);
    }

    getDailyStats(date: string) {
        return this.inner.getDailyStats(date);
    }

    getStatsForLastNDays(n: number) {
        return this.inner.getStatsForLastNDays(n);
    }

    getRecentStats(days: number) {
        return this.inner.getRecentStats(days);
    }
}
