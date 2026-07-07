import { json } from '@sveltejs/kit';

export function generateGameId(): string {
    const hex = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
    return `matchwise-${hex}`;
}

import { getErrorMessage } from '$lib/errorMessage';
export function handleApiError(error: unknown, context: string, status = 500) {
    const message = getErrorMessage(error);
    console.error(`Error ${context}:`, error);
    return json({ error: message }, { status });
}
