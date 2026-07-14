import type { RequestHandler } from './$types';
import { createGameStateGetHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/GameStorage';
import { redactGameForSlot } from '$lib/game/redact';

export const GET: RequestHandler = createGameStateGetHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    redactGame: (game, forSlot) => redactGameForSlot(game, forSlot)
});
