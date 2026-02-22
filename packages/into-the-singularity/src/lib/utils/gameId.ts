/**
 * Game ID validation (shared between client and server - no server-only deps)
 */

export const GAME_ID_PREFIX = 'its-';

export function validateGameId(gameId: string | undefined): string | null {
    if (!gameId || !gameId.startsWith(GAME_ID_PREFIX)) return null;
    return gameId;
}
