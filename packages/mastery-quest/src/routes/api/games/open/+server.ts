import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadOpenGames } from '$lib/server/storage/GameStorage';

export const GET: RequestHandler = async ({ platform }) => {
    const games = await loadOpenGames(platform);
    return json({ games });
};
