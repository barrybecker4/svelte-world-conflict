import { KVStorage } from './KVStorage';
import type { GameRecord } from './types';
import {
    createDailyGameStatsService,
    type DailyGameStatsService
} from 'multiplayer-framework/shared';
import { recordCompletedGameStats } from './statsOutcomes';

const STATS_KEY_PREFIX = 'sn_stats:';

export interface DailyGameStats {
    date: string;
    completedGames: number;
    gamesStarted: number;
    humanWins: number;
    aiWins: number;
    draws: number;
    uniquePlayerNames: string[];
}

function createEmptyStats(date: string): DailyGameStats {
    return {
        date,
        completedGames: 0,
        gamesStarted: 0,
        humanWins: 0,
        aiWins: 0,
        draws: 0,
        uniquePlayerNames: []
    };
}

function normalizeDailyGameStats(stats: DailyGameStats): void {
    stats.humanWins ??= 0;
    stats.aiWins ??= 0;
    stats.draws ??= 0;
    stats.uniquePlayerNames ??= [];
}

function createService(kv: KVStorage): DailyGameStatsService<DailyGameStats, GameRecord> {
    return createDailyGameStatsService({
        keyPrefix: STATS_KEY_PREFIX,
        storage: kv,
        createEmptyStats,
        normalizeStats: normalizeDailyGameStats,
        onGameStarted(stats) {
            stats.gamesStarted++;
        },
        onGameCompleted(stats, game) {
            recordCompletedGameStats(stats, game);
        }
    });
}

export class GameStatsService {
    private readonly inner: DailyGameStatsService<DailyGameStats, GameRecord>;

    constructor(kv: KVStorage) {
        this.inner = createService(kv);
    }

    static create(platform: App.Platform): GameStatsService {
        return new GameStatsService(new KVStorage(platform));
    }

    static createFromKv(kv: KVNamespace): GameStatsService {
        return new GameStatsService(new KVStorage({ env: { SNAKE_KV: kv } } as unknown as App.Platform));
    }

    recordGameStarted(game: GameRecord): Promise<void> {
        return this.inner.recordGameStarted(game);
    }

    recordGameCompleted(game: GameRecord): Promise<void> {
        return this.inner.recordGameCompleted(game);
    }

    getDailyStats(date: string): Promise<DailyGameStats | null> {
        return this.inner.getDailyStats(date);
    }

    getStatsForLastNDays(n: number): Promise<DailyGameStats[]> {
        return this.inner.getStatsForLastNDays(n);
    }
}
