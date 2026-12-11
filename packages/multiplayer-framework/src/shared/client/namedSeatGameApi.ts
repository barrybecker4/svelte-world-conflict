/**
 * Shared HTTP helpers for named-seat game API clients.
 * Games keep mutation methods; CRUD/lobby routes use these helpers.
 */

export async function handleApiResponse<T>(res: Response, op: string): Promise<T> {
    if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? `Failed to ${op}`);
    }
    return res.json() as Promise<T>;
}

/** Like handleApiResponse, but maps HTTP 409 to a conflict error before the generic failure path. */
export async function handleApiResponseRejectingConflict<T>(
    res: Response,
    op: string,
    conflictMessage = 'Version conflict'
): Promise<T> {
    if (res.status === 409) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? conflictMessage);
    }
    return handleApiResponse(res, op);
}

export async function postJson<T>(url: string, body: unknown, op: string): Promise<T> {
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    return handleApiResponse(res, op);
}

export async function postJsonRejectingConflict<T>(
    url: string,
    body: unknown,
    op: string,
    conflictMessage = 'Version conflict'
): Promise<T> {
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    return handleApiResponseRejectingConflict(res, op, conflictMessage);
}

export function namedSeatGameStateUrl(gameId: string, forSlot: number | null): string {
    const q = forSlot === null ? '' : `?forSlot=${encodeURIComponent(String(forSlot))}`;
    const sep = q ? '&' : '?';
    return `/api/game/${gameId}${q}${sep}_=${Date.now()}`;
}

export async function fetchNamedSeatGameState<T>(gameId: string, forSlot: number | null): Promise<T> {
    const res = await fetch(namedSeatGameStateUrl(gameId, forSlot), { cache: 'no-store' });
    return handleApiResponse(res, 'load game');
}

export async function fetchGameById<T>(gameId: string): Promise<T> {
    const res = await fetch(`/api/game/${gameId}`);
    return handleApiResponse(res, 'load game');
}

export async function fetchOpenGames<TOpenGame>(): Promise<TOpenGame[]> {
    const res = await fetch('/api/games/open');
    const data = await handleApiResponse<{ games: TOpenGame[] }>(res, 'load open games');
    return data.games;
}

export async function postNamedSeatCreate<T>(body: unknown): Promise<T> {
    return postJson('/api/game/new', body, 'create game');
}

export async function postNamedSeatJoin<T>(
    gameId: string,
    playerName: string,
    options?: { slotIndex?: number }
): Promise<T> {
    return postJson(
        `/api/game/${gameId}/join`,
        {
            playerName,
            ...(typeof options?.slotIndex === 'number' ? { slotIndex: options.slotIndex } : {})
        },
        'join game'
    );
}

export async function postNamedSeatStart<T>(gameId: string, playerSlotIndex: number): Promise<T> {
    return postJson(`/api/game/${gameId}/start`, { playerSlotIndex }, 'start game');
}
