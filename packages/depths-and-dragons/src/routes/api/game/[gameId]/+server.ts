import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import {
    gamePayloadForFetch,
    parseForSlotParam,
    prepareGameForFetch
} from '$lib/server/game/prepareGameForFetch';

export const GET: RequestHandler = async ({ params, platform, url }) => {
    try {
        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });

        const prepared = prepareGameForFetch(game);
        let payloadGame = prepared.game;
        if (prepared.dirty) {
            try {
                await storage.saveGame(prepared.game, prepared.expectedVersion);
            } catch (error) {
                if (error instanceof VersionConflictError) {
                    payloadGame = (await storage.getGame(params.gameId)) ?? prepared.game;
                } else {
                    throw error;
                }
            }
        }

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
