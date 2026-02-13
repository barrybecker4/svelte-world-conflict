/**
 * Network and connection error utilities
 */

/**
 * Check if an error is a connection/network error (expected when worker or service is unavailable)
 */
export function isConnectionError(error: unknown): boolean {
    if (error == null || typeof error !== 'object') return false;
    if (!(error instanceof Error)) return false;
    const err = error;
    return (
        err.name === 'AbortError' ||
        err.message.includes('fetch failed') ||
        err.message.includes('ECONNREFUSED') ||
        err.message.includes('ENOTFOUND') ||
        err.message.includes('Cannot connect to worker') ||
        (err.cause != null &&
            typeof err.cause === 'object' &&
            'code' in err.cause &&
            (err.cause as { code: string }).code === 'UND_ERR_SOCKET')
    );
}
