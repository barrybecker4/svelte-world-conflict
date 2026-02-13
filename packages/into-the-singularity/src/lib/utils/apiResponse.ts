/**
 * Utilities for parsing API responses (shared between routes and client)
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object';
}

export function getErrorMessageFromJson(value: unknown): string | null {
    if (!value || typeof value !== 'object') return null;
    if ('error' in value) {
        const { error } = value as { error?: unknown };
        if (typeof error === 'string' && error.trim()) return error;
    }
    if ('message' in value) {
        const { message } = value as { message?: unknown };
        if (typeof message === 'string' && message.trim()) return message;
    }
    return null;
}
