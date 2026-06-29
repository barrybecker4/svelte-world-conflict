import { json } from '@sveltejs/kit';

export function generateGameId(): string {
    const hex = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
    return `boggle-${hex}`;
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
