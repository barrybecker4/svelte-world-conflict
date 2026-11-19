import { json } from '@sveltejs/kit';
import { generateShortGameId } from 'shared-ui';

export function generateGameId(): string {
    return generateShortGameId('matchwise');
}

import { getErrorMessage } from '#lib/errorMessage.js';
export function handleApiError(error: unknown, context: string, status = 500) {
    const message = getErrorMessage(error);
    console.error(`Error ${context}:`, error);
    return json({ error: message }, { status });
}
