import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import {
    filterGamesByStaleness,
    mapGameToListEntry,
    cleanupOldGames
} from '$lib/server/routes/listGameHelpers';

export const GET: RequestHandler = async ({ platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const storage = GameStorage.create(validPlatform);
        const allGames = await storage.listOpenGames();
        const now = Date.now();
        const validGames = filterGamesByStaleness(allGames, now, true);
        const expiredGames = filterGamesByStaleness(allGames, now, false);
        await cleanupOldGames(expiredGames, storage);
        const gameList = validGames.map(game => mapGameToListEntry(game));
        return json({ games: gameList });
    } catch (error) {
        return handleApiError(error, 'listing games', { platform });
    }
};
