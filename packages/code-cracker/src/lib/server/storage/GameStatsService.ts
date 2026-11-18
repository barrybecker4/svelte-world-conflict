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

    private async bump(kind: string): Promise<void> {
        const key = `cc_stats:${kind}`;
        const cur = (await this.kv.get<number>(key)) ?? 0;
        await this.kv.put(key, cur + 1);
    }
}
