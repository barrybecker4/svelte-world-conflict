import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, startGame } from '$lib/server/api-utils';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;
        const gameStorage = GameStorage.create(requirePlatform(platform));
        const result = await startGame(gameId, gameStorage);

        if (!result.success) {
            return json({ error: 'Failed to start game' }, { status: 400 });
        }

        return json({ success: true, gameState: result.gameState });
    } catch (error) {
        return handleApiError(error, 'starting game');
    }
};
