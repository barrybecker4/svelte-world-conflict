import { logger } from 'multiplayer-framework/shared';

export async function withStatsGuard(label: string, fn: () => Promise<void>): Promise<void> {
    try {
        await fn();
    } catch (error) {
        logger.error(`Error recording D&D ${label}:`, error);
    }
}
