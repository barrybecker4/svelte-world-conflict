import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { resolveStalemateWhenNoLegalSpooky } from '#lib/game/logic/index.js';
import { requirePlatform } from 'multiplayer-framework/server';

export const GET: RequestHandler = async ({ params, platform }) => {
    const { gameId } = params;
    const storage = GameStorage.create(requirePlatform(platform));
    const game = await storage.getGame(gameId);
    if (!game) {
        return json({ error: 'Game not found' }, { status: 404 });
    }
    const qs = resolveStalemateWhenNoLegalSpooky(game.quantumState);
    if (qs === game.quantumState) {
        return json(game);
    }
    const patched = {
        ...game,
        quantumState: qs,
        currentPlayerSlot: qs.currentPlayer,
        status: 'COMPLETED' as const
    };
    await storage.saveGame(patched);
    return json(patched);
};
