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
    const msg = err.message?.toLowerCase() ?? '';
    return (
        err.name === 'AbortError' ||
        msg.includes('aborted due to timeout') ||
        msg.includes('operation was aborted') ||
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

/**
 * Check if an error is a request timeout (fetch aborted due to AbortSignal.timeout)
 */
export function isTimeoutError(error: unknown): boolean {
    if (error == null || typeof error !== 'object') return false;
    if (!(error instanceof Error)) return false;
    const msg = (error.message ?? '').toLowerCase();
    return msg.includes('aborted due to timeout') || msg.includes('connection timeout');
}
