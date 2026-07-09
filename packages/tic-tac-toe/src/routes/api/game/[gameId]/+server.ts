import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { requirePlatform } from 'multiplayer-framework/server';

export const GET: RequestHandler = async ({ params, platform }) => {
    const { gameId } = params;
    const storage = GameStorage.create(requirePlatform(platform));
    const game = await storage.getGame(gameId);
    if (!game) {
        return json({ error: 'Game not found' }, { status: 404 });
    }
    return json(game);
};
