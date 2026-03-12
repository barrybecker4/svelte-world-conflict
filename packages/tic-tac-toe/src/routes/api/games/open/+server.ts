import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';

export const GET: RequestHandler = async ({ platform }) => {
    try {
        const storage = GameStorage.create(platform!);
        const games = await storage.getOpenGames();
        return json({ games });
    } catch (error) {
        return json({ error: 'Failed to load open games' }, { status: 500 });
    }
};
