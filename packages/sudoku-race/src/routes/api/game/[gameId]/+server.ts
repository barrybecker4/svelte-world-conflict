import type { RequestHandler } from './$types';
import { createGameStateGetHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/GameStorage';
import { redactGameForApi } from '$lib/game/wire/redact';

export const GET: RequestHandler = createGameStateGetHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    redactGame: (game, forSlot) => redactGameForApi(game, forSlot)
});
