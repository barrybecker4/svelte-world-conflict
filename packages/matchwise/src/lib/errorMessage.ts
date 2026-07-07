export function getErrorMessage(error: unknown, fallback = ''): string {
    if (error instanceof Error) return error.message;
    if (typeof error === 'string' && error) return error;
    return fallback;
}
