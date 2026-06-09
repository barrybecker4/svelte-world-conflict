import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import {
    gamePayloadForFetch,
    parseForSlotParam,
    persistPreparedGameForFetch,
    prepareGameForFetch
} from '$lib/server/game/prepareGameForFetch';

export const GET: RequestHandler = async ({ params, platform, url }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });

        const prepared = prepareGameForFetch(game);
        const payloadGame = await persistPreparedGameForFetch(storage, params.gameId, prepared);

        const forSlot = parseForSlotParam(url.searchParams.get('forSlot'));
        const payload = gamePayloadForFetch(payloadGame, forSlot);

        return json(
            { game: payload },
            { headers: { 'Cache-Control': 'no-store' } }
        );
    } catch (error) {
        return handleApiError(error, 'loading game');
    }
};
