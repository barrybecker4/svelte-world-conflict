import { KVStorage } from '../KVStorage';
import type { DailyGameStats } from './types';
import type { GameRecord } from '#lib/game/types.js';
import { isBabbleGameRecord } from '#lib/game/guards.js';
import {
    applyCompletionPlayerStats,
    createDailyGameStatsService,
    mergeHumanPlayerNames,
    type DailyGameStatsService
} from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'babble_stats:';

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
        wordsFoundSum: 0,
        possibleWordsSum: 0,
        errors: []
    };
}

function normalizeDailyGameStats(stats: DailyGameStats): void {
    stats.startedPlayerNames ??= [];
    stats.uniquePlayerNames ??= [];
    stats.errors ??= [];
    stats.wordsFoundSum ??= 0;
    stats.possibleWordsSum ??= 0;
}

export function wordsFoundInGame(game: GameRecord): number {
    return game.babble.moveHistory
        .filter(m => m.kind === 'place')
        .reduce((n, m) => n + (m.words?.length ?? 0), 0);
}

export function possibleWordsInGame(_game: GameRecord): number {
    return 0;
}

function createService(platform: App.Platform): DailyGameStatsService<DailyGameStats, GameRecord> {
    const kv = new KVStorage(platform);
    return createDailyGameStatsService({
        keyPrefix: STATS_KEY_PREFIX,
        storage: kv,
        createEmptyStats,
        normalizeStats: normalizeDailyGameStats,
        isGameRecord: (g): g is GameRecord => isBabbleGameRecord(g),
        onGameStarted(stats, game) {
            stats.gamesStarted++;
            mergeHumanPlayerNames(stats, game, 'startedPlayerNames');
        },
        onGameCompleted(stats, game) {
            stats.completedGames++;
            applyCompletionPlayerStats(stats, game);
            stats.wordsFoundSum += wordsFoundInGame(game);
            stats.possibleWordsSum += possibleWordsInGame(game);
        },
        onPlayersSeen(stats, game) {
            mergeHumanPlayerNames(stats, game, 'startedPlayerNames');
        }
    });
}

export class GameStatsService {
    private readonly inner: DailyGameStatsService<DailyGameStats, GameRecord>;

    constructor(platform: App.Platform) {
        this.inner = createService(platform);
    }

    static create(platform: App.Platform): GameStatsService {
        return new GameStatsService(platform);
    }

    recordGameStarted(game: GameRecord) {
        return this.inner.recordGameStarted(game);
    }

    recordGameAbandoned(gameId: string) {
        return this.inner.recordGameAbandoned(gameId);
    }

    recordGameCompleted(game: GameRecord) {
        return this.inner.recordGameCompleted(game);
    }

    recordRoundCompleted(game: GameRecord) {
        return this.recordGameCompleted(game);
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
