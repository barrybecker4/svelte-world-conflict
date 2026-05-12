import { json } from '@sveltejs/kit';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { logger } from 'multiplayer-framework/shared';

export function generateGameId(): string {
    const hex = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
    return `qttt-${hex}`;
}

export function getErrorMessage(error: unknown): string {
    if (error instanceof Error) return error.message;
    return String(error);
}

export interface HandleApiErrorOptions {
    status?: number;
    platform?: App.Platform;
    gameId?: string;
}

export function handleApiError(
    error: unknown,
    context: string,
    statusOrOptions: number | HandleApiErrorOptions = 500
) {
    const options: HandleApiErrorOptions =
        typeof statusOrOptions === 'number' ? { status: statusOrOptions } : statusOrOptions;

    const { status = 500, platform, gameId } = options;

    const message = getErrorMessage(error);
    logger.error(`Error ${context}:`, error);

    if (platform) {
        const statsService = GameStatsService.create(platform);
        const errorObj = error instanceof Error ? error : new Error(message);
        statsService.recordError(errorObj, gameId).catch(recordError => {
            logger.error('Failed to record error in stats:', recordError);
        });
    }

    return json({ error: message }, { status });
}
