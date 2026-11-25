/** Rematch POST returns `rematchGameId`. A sibling `game.gameId` is not the navigation key. */
export function rematchDestinationId(response: {
    rematchGameId?: string | null;
    /** Present on the rematch API payload; ignored for navigation. */
    created?: boolean;
    game?: { gameId?: string };
    /** Current-game id if a client mistakenly passes the whole record shape. */
    gameId?: string;
}): string | null {
    const id = response.rematchGameId?.trim() ?? '';
    return id.length > 0 ? id : null;
}
