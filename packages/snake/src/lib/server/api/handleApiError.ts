import { json } from '@sveltejs/kit';
import { logger } from 'multiplayer-framework/shared';

export function handleApiError(error: unknown, context: string): Response {
    const message = error instanceof Error ? error.message : 'Unknown error';
    logger.error(`Error ${context}: ${message}`);
    return json({ error: message, context }, { status: 500 });
}
