import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';

export const GET: RequestHandler = async ({ platform }) => {
    try {
        const storage = GameStorage.create(platform!);
        const games = await storage.getOpenGames();
        return json({ games });
    } catch (error) {
        return handleApiError(error, 'listing open games');
    }
};
