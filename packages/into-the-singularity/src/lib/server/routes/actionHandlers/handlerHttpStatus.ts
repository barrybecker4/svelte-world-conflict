/** HTTP status mapping for in-game action validation errors (worker-safe, no route imports). */
export function httpStatusForHandlerError(message: string): 404 | 400 | 403 {
    if (message === 'Game not found' || message === 'Company not found') return 404;
    if (message.includes('Invalid')) return 400;
    if (message.startsWith('Policy question') || message.includes('already voted on this question')) {
        return 400;
    }
    return 403;
}
