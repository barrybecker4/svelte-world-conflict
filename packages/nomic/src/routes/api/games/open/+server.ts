import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';

export const GET: RequestHandler = async ({ platform }) => {
    const storage = GameStorage.create(platform!);
    const games = await storage.getOpenGames();
    return json({ games });
};
