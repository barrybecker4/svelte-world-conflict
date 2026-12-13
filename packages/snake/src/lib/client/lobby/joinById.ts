/** Snake ids are lowercase (`sn-<hex>` / `sn_…`); mobile keyboards may capitalize the first letter. */
export function normalizeJoinGameId(rawId: string): string {
    return rawId.trim().toLowerCase();
}

export function describeJoinFailure(gameId: string, error: unknown): string {
    const message = error instanceof Error ? error.message : '';
    if (/not found/i.test(message)) {
        return `No game found with ID "${gameId}". Check the ID and try again.`;
    }
    return message
        ? `Could not join "${gameId}": ${message}`
        : `Could not join "${gameId}". Please try again.`;
}
