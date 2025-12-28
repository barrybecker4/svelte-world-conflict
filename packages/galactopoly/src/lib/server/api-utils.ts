/**
 * API utility functions
 */
import { json } from '@sveltejs/kit';
import { logger } from 'multiplayer-framework/shared';

export function generateGameId(): string {
    return `galactopoly-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

export function handleApiError(error: unknown, operation: string, context?: Record<string, any>): Response {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    logger.error(`Error ${operation}:`, error, context);
    return json({ error: errorMessage }, { status: 500 });
}

