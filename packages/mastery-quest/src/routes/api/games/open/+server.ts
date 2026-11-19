import type { RequestHandler } from './$types';
import { createSimpleOpenGamesHandler } from 'multiplayer-framework/server';
import { loadOpenGames } from '#lib/server/storage/GameStorage.js';

export const GET: RequestHandler = createSimpleOpenGamesHandler({
    createStorage: (platform: App.Platform) => ({
        getOpenGames: () => loadOpenGames(platform)
    })
});
