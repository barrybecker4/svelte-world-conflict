import { logger } from 'multiplayer-framework/shared';

export function mqLog(gameId: string, event: string, data?: Record<string, unknown>): void {
    logger.info(`[MQ:${gameId}] ${event}`, data);
}

export function mqWarn(gameId: string, event: string, data?: unknown): void {
    logger.warn(`[MQ:${gameId}] ${event}`, data);
}

export function mqError(gameId: string, event: string, data?: unknown): void {
    logger.error(`[MQ:${gameId}] ${event}`, data);
}
