/**
 * Build a full, shareable URL that deep-links into a game.
 * All games use the /game/[gameId] route convention.
 */
export function buildGameInviteUrl(gameId: string, origin?: string): string {
    const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
    return `${base}/game/${gameId}`;
}
