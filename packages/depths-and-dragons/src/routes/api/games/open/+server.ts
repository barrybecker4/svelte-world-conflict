import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';

export const GET: RequestHandler = async ({ platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const storage = GameStorage.create(validPlatform);
        const games = await storage.getOpenGames();
        return json({ games });
    } catch (error) {
        return handleApiError(error, 'listing open games');
    }
};
