import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { getHumanPlayerIds, serializeGameStateForResponse } from '#lib/server/api-utils.js';
import { requireGameRecordWithState } from '#lib/server/routes/gameLoadResponses.js';
import { handleGameIdRoute } from '#lib/server/routes/gameRouteShell.js';

export const GET: RequestHandler = handleGameIdRoute('getting game state', async ({ gameId, platform }) => {
    const storage = GameStorage.create(platform);
    const loaded = requireGameRecordWithState(await storage.getGame(gameId));
    if (!loaded.ok) {
        return loaded.response;
    }
    const game = loaded.game;

    if (game.status === 'ACTIVE') {
        void storage.ensureGameRoomStarted(game);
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
