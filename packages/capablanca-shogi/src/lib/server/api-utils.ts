import { json } from '@sveltejs/kit';
import { logger } from 'multiplayer-framework/shared';

export function generateGameId(): string {
    const hex = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
    return `csc-${hex}`;
}

export function getErrorMessage(error: unknown): string {
    if (error instanceof Error) return error.message;
    return String(error);
}

export interface HandleApiErrorOptions {
    status?: number;
    gameId?: string;
}

export function handleApiError(
    error: unknown,
    context: string,
    statusOrOptions: number | HandleApiErrorOptions = 500
) {
    const options: HandleApiErrorOptions =
        typeof statusOrOptions === 'number' ? { status: statusOrOptions } : statusOrOptions;
    const { status = 500 } = options;
    const message = getErrorMessage(error);
    logger.error(`Error ${context}:`, error);
    return json({ error: message }, { status });
}
