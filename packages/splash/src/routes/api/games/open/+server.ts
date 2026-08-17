import type { RequestHandler } from './$types';
import { createSimpleOpenGamesHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/storage/GameStorage';

export const GET: RequestHandler = createSimpleOpenGamesHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform)
});
