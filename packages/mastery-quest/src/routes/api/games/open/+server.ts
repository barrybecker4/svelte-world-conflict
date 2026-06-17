import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadOpenGames } from '$lib/server/storage/GameStorage';

export const GET: RequestHandler = async ({ platform }) => {
    const games = await loadOpenGames(platform);
    const sanitized = games.map(({ slotClaims, ...rest }) => ({
        ...rest,
        claimedSlots: Object.keys(slotClaims ?? {})
    }));
    return json({ games: sanitized });
};
