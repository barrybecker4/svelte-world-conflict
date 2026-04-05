import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import {
    getHumanPlayerIds,
    handleApiError,
    parseValidGameIdParam,
    requirePlatform,
    serializeGameStateForResponse
} from '$lib/server/api-utils';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const parsed = parseValidGameIdParam(params.gameId);
        if (!parsed.ok) {
            return parsed.response;
        }
        const { gameId } = parsed;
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
        const gameStatePayload = serializeGameStateForResponse(game.gameState, humanIdsOptional);
        return json({
            gameId,
            status: game.status,
            gameState: gameStatePayload,
            players: game.players
        });
    } catch (error) {
        return handleApiError(error, 'getting game state', { gameId: params.gameId, platform });
    }
};
