import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { getHumanPlayerIds, serializeGameStateForResponse } from '$lib/server/api-utils';
import { handleGameIdRoute } from '$lib/server/routes/gameRouteShell';

export const GET: RequestHandler = handleGameIdRoute('getting game state', async ({ gameId, platform }) => {
    const storage = GameStorage.create(platform);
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
});
