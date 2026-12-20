import { requireRoomCode } from './inviteLink';
import { playPath } from './playPath';

const CONNECTION_ERROR = 'Could not reach the room service. Check your connection and try again.';

async function lookupRoom(input: string, request: typeof fetch): Promise<string> {
    const code = requireRoomCode(input);
    let response: Response;
    try {
        response = await request(`/api/games/code/${code}`, { cache: 'no-store' });
    } catch {
        throw new Error(CONNECTION_ERROR);
    }
    const data: unknown = await response.json().catch(() => null);
    if (!data || typeof data !== 'object') throw new Error(CONNECTION_ERROR);
    if (!response.ok) {
        const message = 'error' in data && typeof data.error === 'string' && data.error.trim();
        throw new Error(message || 'Room unavailable. Check the code or ask the host for a new invitation.');
    }
    if (!('gameId' in data) || typeof data.gameId !== 'string' || !data.gameId) throw new Error(CONNECTION_ERROR);
    return data.gameId;
}

/** Look up a pending room without claiming a seat. */
export async function findRoom(code: string): Promise<void> {
    const gameId = await lookupRoom(code, fetch);
    window.location.assign(playPath(gameId));
}

type RoomEntry = {
    url: URL;
    params: { code: string };
    fetch: typeof fetch;
};

/** Client-only Kit load. Redirect with the app's Kit instance, outside the error handler. */
export async function loadRoomEntry(
    { url, params, fetch }: RoomEntry,
    redirect: (status: 307, path: string) => never
): Promise<{ message: string }> {
    if (url.pathname.startsWith('/play/')) {
        return { message: 'This play link belongs to another tab or has expired. Ask the host for a room code.' };
    }
    let path: string;
    try {
        const legacy = url.pathname.startsWith('/game/');
        const gameId = legacy ? params.code : await lookupRoom(params.code, fetch);
        const spectate = url.searchParams.get('spectate') === '1';
        path = playPath(gameId) + (spectate ? '?spectate=1' : '');
    } catch (error) {
        return { message: error instanceof Error ? error.message : CONNECTION_ERROR };
    }
    redirect(307, path);
}
