async function postRematchAction<T>(
    gameId: string,
    path: 'rematch' | 'arrive',
    playerSlotIndex: number,
    fallback: string
): Promise<T> {
    const response = await fetch(`/api/game/${gameId}/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerSlotIndex })
    });
    const body = (await response.json().catch(() => ({}))) as T & { error?: string };
    if (!response.ok) {
        throw new Error(body.error || fallback);
    }
    return body;
}

export function requestRematch(
    gameId: string,
    playerSlotIndex: number
): Promise<{ rematchGameId: string; created: boolean }> {
    return postRematchAction(gameId, 'rematch', playerSlotIndex, 'Failed to create rematch');
}

export function requestRematchArrival(gameId: string, playerSlotIndex: number): Promise<{ started: boolean }> {
    return postRematchAction(gameId, 'arrive', playerSlotIndex, 'Failed to record rematch arrival');
}
