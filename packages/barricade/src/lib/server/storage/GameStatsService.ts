import { KVStorage } from '../KVStorage';
import { logger } from 'multiplayer-framework/shared';

export class GameStatsService {
    private kv: KVStorage;

    constructor(platform: App.Platform) {
        this.kv = new KVStorage(platform);
    }

    static create(platform: App.Platform): GameStatsService {
        return new GameStatsService(platform);
    }

    async recordGameStarted(): Promise<void> {
        try {
            await this.bump('started');
        } catch (error) {
            logger.error('Error recording game started stats:', error);
        }
    }

    async recordGameCompleted(): Promise<void> {
        try {
            await this.bump('completed');
        } catch (error) {
            logger.error('Error recording game completion stats:', error);
        }
    }

    async recordGameAbandoned(gameId: string): Promise<void> {
        try {
            await this.bump('abandoned');
            logger.debug(`Recorded game abandoned: ${gameId}`);
        } catch (error) {
            logger.error('Error recording game abandoned stats:', error);
        }
    }

    async recordError(error: Error, gameId?: string): Promise<void> {
        try {
            logger.error(`Barricade error${gameId ? ` (${gameId})` : ''}:`, error.message);
            await this.bump('errors');
        } catch (recordError) {
            logger.error('Error recording error stats:', recordError);
        }
    }

    private async bump(field: string): Promise<void> {
        const date = new Date().toISOString().split('T')[0];
        const key = `bar_stats:${date}`;
        const existing = (await this.kv.get<Record<string, number>>(key)) ?? {};
        existing[field] = (existing[field] ?? 0) + 1;
        await this.kv.put(key, existing);
    }
}
