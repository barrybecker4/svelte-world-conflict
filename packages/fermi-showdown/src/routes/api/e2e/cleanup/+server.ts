import type { RequestHandler } from './$types';
import { createE2eCleanupHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/GameStorage';

export const DELETE: RequestHandler = createE2eCleanupHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform)
});
