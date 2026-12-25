import { json } from '@sveltejs/kit';
import { generateShortGameId } from 'shared-ui';

export function generateGameId(): string {
    return generateShortGameId('echeck');
}

export function getErrorMessage(error: unknown): string {
    if (error instanceof Error) return error.message;
    return String(error);
}

export function handleApiError(error: unknown, context: string, status = 500) {
    const message = getErrorMessage(error);
    console.error(`Error ${context}:`, error);
    return json({ error: message }, { status });
}
