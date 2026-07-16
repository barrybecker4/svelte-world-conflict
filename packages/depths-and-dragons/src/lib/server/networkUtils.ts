export function isConnectionError(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    const msg = error.message?.toLowerCase() ?? '';
    // AbortSignal.timeout() throws TimeoutError (DOMException); fetch abort uses AbortError.
    if (
        error.name === 'AbortError' ||
        error.name === 'TimeoutError' ||
        msg.includes('fetch failed') ||
        msg.includes('econnrefused') ||
        msg.includes('cannot connect') ||
        msg.includes('aborted due to timeout') ||
        msg.includes('the operation was aborted')
    ) {
        return true;
    }
    const cause = (error as { cause?: unknown }).cause;
    if (cause && typeof cause === 'object' && 'code' in cause) {
        const code = (cause as { code?: string }).code;
        return code === 'ECONNREFUSED' || code === 'UND_ERR_SOCKET' || code === 'UND_ERR_ABORTED';
    }
    return false;
}
