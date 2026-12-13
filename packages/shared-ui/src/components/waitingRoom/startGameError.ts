/** Normalize a waiting-room Start failure for host-facing display. */
export function formatStartGameError(error: unknown): string {
    return error instanceof Error && error.message.trim()
        ? error.message
        : 'Failed to start game';
}
