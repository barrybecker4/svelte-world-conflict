import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { getGamePayload, getRematchLink } from '#lib/server/handlers/getGameHandler.js';

export const GET: RequestHandler = async ({ params, platform, url }) => {
    try {
        const gameStorage = GameStorage.create(requirePlatform(platform));
        if (url.searchParams.get('rematch') === '1') {
            const link = await getRematchLink(params.gameId, gameStorage);
            if (link.kind === 'not_found') {
                return json({ error: 'Game not found' }, { status: 404 });
            }
            return json({ rematchGameId: link.rematchGameId });
        }
        const result = await getGamePayload(params.gameId, gameStorage);

        if (result.kind === 'not_found') {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        return json(result.payload);
    } catch (error) {
        return handleApiError(error, 'loading game');
    }
};
