import { KVStorage } from '../KVStorage';
import type { DailyGameStats } from './types';
import type { GameRecord } from '#lib/game/types.js';
import { isFermiGameRecord } from '#lib/game/guards.js';
import {
    createDailyGameStatsService,
    type DailyGameStatsService
} from 'multiplayer-framework/shared';

const STATS_KEY_PREFIX = 'fermi_stats:';

function createEmptyStats(date: string): DailyGameStats {
    return {
        date,
        completedGames: 0,
        incompleteGames: 0,
        gamesStarted: 0,
        gamesWithMultipleHumans: 0,
        totalHumanPlayers: 0,
        totalAiPlayers: 0,
        uniquePlayerNames: [],
        totalTurns: 0,
        minTurns: Infinity,
        maxTurns: 0,
        endReasons: {
            elimination: 0,
            turnLimit: 0,
            resignation: 0
        },
        winners: {
            human: 0,
            ai: 0,
            drawn: 0
        },
        errors: []
    };
}

function normalizeDailyGameStats(stats: DailyGameStats): void {
    if (stats.minTurns === null || stats.minTurns === undefined) {
        stats.minTurns = Infinity;
    }
    stats.errors ??= [];
}

function roundsForCompletedGame(game: GameRecord): number {
    return Math.max(0, game.fermi.totalRounds);
}

function updatePlayerCounts(stats: DailyGameStats, game: GameRecord): void {
    const humanPlayers = game.players.filter(p => !p.isAI);
    const aiPlayers = game.players.filter(p => p.isAI);

    stats.totalHumanPlayers += humanPlayers.length;
    stats.totalAiPlayers += aiPlayers.length;

    if (humanPlayers.length >= 2) {
        stats.gamesWithMultipleHumans++;
    }

    const namesSet = new Set(stats.uniquePlayerNames);
    for (const player of humanPlayers) {
        const name = player.name?.trim();
        if (name) {
            namesSet.add(name);
        }
    }
    stats.uniquePlayerNames = Array.from(namesSet);
}

function updateRoundStats(stats: DailyGameStats, rounds: number): void {
    stats.totalTurns += rounds;
    stats.minTurns = Math.min(stats.minTurns === Infinity ? rounds : stats.minTurns, rounds);
    stats.maxTurns = Math.max(stats.maxTurns, rounds);
}

function updateWinnerStats(stats: DailyGameStats, game: GameRecord): void {
    const seated = game.players.filter(p => p.name);
    if (seated.length === 0) {
        stats.winners.drawn++;
        return;
    }
    const scores = game.fermi.scores;
    let max = -Infinity;
    for (const p of seated) {
        max = Math.max(max, scores[String(p.slotIndex)] ?? 0);
    }
    const leaders = seated.filter(p => (scores[String(p.slotIndex)] ?? 0) === max);
    if (leaders.length !== 1) {
        stats.winners.drawn++;
        return;
    }
    const w = leaders[0];
    if (w.isAI) {
        stats.winners.ai++;
    } else {
        stats.winners.human++;
    }
}

/** Sentinel for start-only recording (no game payload from callers). */
const START_ONLY = {} as GameRecord;

function createService(platform: App.Platform): DailyGameStatsService<DailyGameStats, GameRecord> {
    const kv = new KVStorage(platform);
    return createDailyGameStatsService({
        keyPrefix: STATS_KEY_PREFIX,
        storage: kv,
        createEmptyStats,
        normalizeStats: normalizeDailyGameStats,
        onGameStarted(stats) {
            stats.gamesStarted++;
        },
        onGameCompleted(stats, game) {
            if (!isFermiGameRecord(game)) return;
            stats.completedGames++;
            updatePlayerCounts(stats, game);
            updateRoundStats(stats, roundsForCompletedGame(game));
            stats.endReasons.elimination++;
            updateWinnerStats(stats, game);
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

    recordGameCompleted(game: GameRecord) {
        return this.inner.recordGameCompleted(game);
    }

    recordGameStarted() {
        return this.inner.recordGameStarted(START_ONLY);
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
