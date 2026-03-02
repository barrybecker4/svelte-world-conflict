/**
 * API route for fetching macro history for charts.
 * Returns full macro history; charts filter by period client-side.
 * Prefers in-memory game state when available (avoids stale data from save throttling).
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { getGameState } from '$lib/server/game/GameLoopService';
import { getHumanPlayerIds, handleApiError, requirePlatform } from '$lib/server/api-utils';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const { gameId } = params;
        const inMemoryState = getGameState(gameId);
        if (inMemoryState?.macroHistory) {
            const macroHistory = inMemoryState.macroHistory.map((e) => ({
                date: e.date instanceof Date ? e.date.toISOString() : e.date,
                indicators: e.indicators
            }));
            const currentDate =
                inMemoryState.currentDate instanceof Date
                    ? inMemoryState.currentDate.toISOString()
                    : String(inMemoryState.currentDate);
            return json({ macroHistory, currentDate });
        }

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
