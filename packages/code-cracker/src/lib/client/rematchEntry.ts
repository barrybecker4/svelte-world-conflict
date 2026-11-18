/** Rematch POST returns `rematchGameId`. A sibling `game.gameId` is not the navigation key. */
export function rematchDestinationId(response: { rematchGameId?: string | null }): string | null {
    const id = response.rematchGameId?.trim() ?? '';
    return id.length > 0 ? id : null;
}
