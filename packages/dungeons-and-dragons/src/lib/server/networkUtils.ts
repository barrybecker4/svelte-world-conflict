export function isConnectionError(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    const msg = error.message?.toLowerCase() ?? '';
    if (
        error.name === 'AbortError' ||
        msg.includes('fetch failed') ||
        msg.includes('econnrefused') ||
        msg.includes('cannot connect')
    ) {
        return true;
    }
    const cause = (error as { cause?: unknown }).cause;
    if (cause && typeof cause === 'object' && 'code' in cause) {
        const code = (cause as { code?: string }).code;
        return code === 'ECONNREFUSED' || code === 'UND_ERR_SOCKET';
    }
    return false;
}
