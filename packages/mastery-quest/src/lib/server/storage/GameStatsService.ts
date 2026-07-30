import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';

const STATS_KEY_PREFIX = 'mq_stats:';

export interface DailyGameStats {
    date: string;
    completedGames: number;
    gamesStarted: number;
    uniquePlayerNames: string[];
    startedPlayerNames: string[];
}

function createEmptyStats(date: string): DailyGameStats {
    return {
        date,
        completedGames: 0,
        gamesStarted: 0,
        uniquePlayerNames: [],
        startedPlayerNames: []
    };
}

function getTodayDateKey(): string {
    return new Date().toISOString().split('T')[0];
}

function addUniqueNames(target: string[], game: MasteryQuestGameRecord): void {
    const namesSet = new Set(target);
    for (const player of game.players) {
        if (player.name?.trim()) {
            namesSet.add(player.name.trim());
        }
    }
    target.length = 0;
    target.push(...namesSet);
}

export class GameStatsService {
    constructor(private readonly kv: KVNamespace) {}

    static createFromKv(kv: KVNamespace): GameStatsService {
        return new GameStatsService(kv);
    }

    static create(platform: App.Platform | undefined): GameStatsService | null {
        const kv = platform?.env?.MQ_KV as KVNamespace | undefined;
        if (!kv) return null;
        return new GameStatsService(kv);
    }

    private getStatsKey(date: string): string {
        return `${STATS_KEY_PREFIX}${date}`;
    }

    private async getOrCreateStats(date: string): Promise<DailyGameStats> {
        const raw = await this.kv.get(this.getStatsKey(date));
        if (raw) {
            const existing = JSON.parse(raw) as DailyGameStats;
            existing.uniquePlayerNames ??= [];
            existing.startedPlayerNames ??= [];
            return existing;
        }
        return createEmptyStats(date);
    }

    private async saveStats(stats: DailyGameStats): Promise<void> {
        await this.kv.put(this.getStatsKey(stats.date), JSON.stringify(stats));
    }

    async recordGameStarted(game?: MasteryQuestGameRecord): Promise<void> {
        try {
            const stats = await this.getOrCreateStats(getTodayDateKey());
            stats.gamesStarted++;
            if (game) {
                addUniqueNames(stats.startedPlayerNames, game);
            }
            await this.saveStats(stats);
        } catch {
            // best-effort
        }
    }

    async recordGameCompleted(game: MasteryQuestGameRecord): Promise<void> {
        try {
            const stats = await this.getOrCreateStats(getTodayDateKey());
            stats.completedGames++;
            addUniqueNames(stats.uniquePlayerNames, game);
            await this.saveStats(stats);
        } catch {
            // best-effort
        }
    }
}

export async function recordMasteryQuestStatsAfterSave(
    kv: KVNamespace | undefined,
    game: MasteryQuestGameRecord,
    previousStatus?: string
): Promise<void> {
    if (!kv) return;
    const stats = GameStatsService.createFromKv(kv);

    if (game.status === 'ACTIVE' && previousStatus !== 'ACTIVE') {
        await stats.recordGameStarted(game);
        return;
    }

    if (game.status === 'COMPLETED' && previousStatus !== 'COMPLETED') {
        await stats.recordGameCompleted(game);
    }
}
