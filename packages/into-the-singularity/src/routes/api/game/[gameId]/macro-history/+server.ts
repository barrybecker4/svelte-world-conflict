/**
 * API route for fetching macro history for charts.
 * Returns full macro history; charts filter by period client-side.
 * Reduces broadcast payload by fetching on-demand when viewing chart pages.
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { getHumanPlayerIds, handleApiError, requirePlatform } from '$lib/server/api-utils';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const { gameId } = params;
        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (!game.gameState) {
            return json({ error: 'Game state not initialized' }, { status: 500 });
        }

        const humanPlayerIds = getHumanPlayerIds(game);
        const humanIdsOptional = humanPlayerIds.size > 0 ? humanPlayerIds : undefined;
        const serialized = serializeGameState(game.gameState, humanIdsOptional);
        const macroHistory = serialized.macroHistory || [];
        const currentDate = serialized.currentDate;
        return json({ macroHistory, currentDate });
    } catch (error) {
        return handleApiError(error, 'getting macro history', {
            gameId: params.gameId,
            platform
        });
    }
};
