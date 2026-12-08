import type { RequestHandler } from './$types';
import { createGameStateGetHandler } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/GameStorage.js';

export const GET: RequestHandler = createGameStateGetHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    redactGame: game => game
});
