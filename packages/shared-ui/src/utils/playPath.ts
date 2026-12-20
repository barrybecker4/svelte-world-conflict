import { generateShortGameId } from './gameId';

const ROOM_PREFIX = 'shared-ui:room:';
const PLAY_PREFIX = 'shared-ui:play:';
const STORAGE_ERROR = 'Allow site storage in this tab to open the room, then try again.';

/** A play URL is a tab-local bookmark, not an invitation or a seat credential. */
export function playPath(gameId: string): string {
    if (!/^[\w-]+$/.test(gameId)) throw new Error('Invalid room. Check the invitation and try again.');

    try {
        const storage = window.sessionStorage;
        const existing = storage.getItem(ROOM_PREFIX + gameId);
        if (existing && storage.getItem(PLAY_PREFIX + existing) === gameId) {
            return `/play/${existing}`;
        }

        let key: string;
        do {
            key = generateShortGameId();
        } while (storage.getItem(PLAY_PREFIX + key) !== null);

        storage.setItem(PLAY_PREFIX + key, gameId);
        storage.setItem(ROOM_PREFIX + gameId, key);
        return `/play/${key}`;
    } catch {
        throw new Error(STORAGE_ERROR);
    }
}

/**
 * Route document requests through the client-only entry page: the server can't
 * read sessionStorage. In the browser, Kit matches the original game page and
 * gives it the real params.gameId without changing the address bar.
 */
export function rerouteRoom({ url }: { url: URL }): string | undefined {
    const match = /^\/(game|play)\/([^/]+)\/?$/.exec(url.pathname);
    if (!match) return;

    const [, route, key] = match;
    if (route === 'play' && typeof window !== 'undefined') {
        try {
            const gameId = window.sessionStorage.getItem(PLAY_PREFIX + key);
            if (gameId) return `/game/${encodeURIComponent(gameId)}`;
        } catch {
            // Storage is blocked. The entry page explains how to reopen the room.
        }
    }
    return `/join/${key}`;
}
