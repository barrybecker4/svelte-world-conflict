import { KVStorage } from '../KVStorage';
import type { DailyGameStats } from './types';
import type { GameRecord } from '#lib/game/types.js';
import { isBoggleGameRecord } from '#lib/game/guards.js';
import { occupiedSlots } from '#lib/game/phases.js';
import { findAllWordsOnGrid } from '#lib/game/puzzleSolver.js';
import { validateWordSubmission } from '#lib/game/pathValidation.js';
import {
    applyCompletionPlayerStats,
    createDailyGameStatsService,
    mergeHumanPlayerNames,
    type DailyGameStatsService
} from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'boggle_stats:';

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
    if (stats.wordsFoundSum === undefined) {
        const legacy = stats as DailyGameStats & { totalTurns?: number };
        stats.wordsFoundSum = legacy.totalTurns ?? 0;
    }
    stats.possibleWordsSum ??= 0;
}

function wordsFoundFromBreakdown(game: GameRecord): number {
    const breakdown = game.boggle.breakdown;
    if (!breakdown) return 0;

    const found = new Set<string>();
    for (const slot of occupiedSlots(game)) {
        for (const w of breakdown.bySlot[String(slot)]?.words ?? []) {
            if (w.valid && !w.duplicate) {
                found.add(w.word);
            }
        }
    }
    return found.size;
}

export function wordsFoundInGame(game: GameRecord): number {
    if (game.boggle.grid?.length) {
        const found = new Set<string>();
        for (const slot of occupiedSlots(game)) {
            const submitted = game.boggle.wordsBySlot[String(slot)] ?? [];
            for (const raw of submitted) {
                const validation = validateWordSubmission(game.boggle.grid, raw);
                if (validation.ok) {
                    found.add(validation.word);
                }
            }
        }
        if (found.size > 0) return found.size;
    }

    return wordsFoundFromBreakdown(game);
}

export function possibleWordsInGame(game: GameRecord): number {
    if (game.boggle.allPuzzleWords) return game.boggle.allPuzzleWords.length;
    if (!game.boggle.grid?.length) return 0;
    return findAllWordsOnGrid(game.boggle.grid).length;
}

function createService(platform: App.Platform): DailyGameStatsService<DailyGameStats, GameRecord> {
    const kv = new KVStorage(platform);
    return createDailyGameStatsService({
        keyPrefix: STATS_KEY_PREFIX,
        storage: kv,
        createEmptyStats,
        normalizeStats: normalizeDailyGameStats,
        isGameRecord: (g): g is GameRecord => isBoggleGameRecord(g),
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

    recordRoundCompleted(game: GameRecord) {
        return this.inner.recordGameCompleted(game);
    }

    recordGameStarted(game?: GameRecord) {
        if (!game) return Promise.resolve();
        return this.inner.recordGameStarted(game);
    }

    recordPlayersSeen(game: GameRecord) {
        return this.inner.recordPlayersSeen(game);
    }

    recordGameAbandoned(gameId: string) {
        return this.inner.recordGameAbandoned(gameId);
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
}
