import { json } from '@sveltejs/kit';
import { logger } from 'multiplayer-framework/shared';

/** Client-facing API error with an HTTP status (defaults to 400). */
export class ApiError extends Error {
    readonly status: number;

    constructor(message: string, status = 400) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

export interface HandleApiErrorOptions {
    status?: number;
}

export function handleApiError(
    error: unknown,
    context: string,
    statusOrOptions: number | HandleApiErrorOptions = 500
): Response {
    const options: HandleApiErrorOptions =
        typeof statusOrOptions === 'number' ? { status: statusOrOptions } : statusOrOptions;

    const message = error instanceof Error ? error.message : 'Unknown error';
    const status = options.status ?? (error instanceof ApiError ? error.status : 500);

    if (status >= 500) {
        logger.error(`Error ${context}: ${message}`);
    } else {
        logger.warn(`Error ${context}: ${message}`);
    }

    return json({ error: message, context }, { status });
}
