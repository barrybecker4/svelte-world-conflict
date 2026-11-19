import { json } from '@sveltejs/kit';
import { parseActionType } from '#lib/server/routes/actionRouteHelpers.js';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { forwardActiveMutation } from '#lib/server/game/room/gameRoomClient.js';
import { logger } from 'multiplayer-framework/shared';
import { isLocalNodeDev } from '#lib/server/runtimeUtils.js';
import type { ActionRequestBody } from '#lib/server/game/room/activeGameMutations/applyPlayerAction.js';

export async function handleActionPost(params: {
    gameId: string;
    body: ActionRequestBody;
    platform: App.Platform;
}): Promise<Response> {
    const actionType = parseActionType(params.body.action);
    if (!actionType) {
        return json({ error: `Invalid action: ${params.body.action}` }, { status: 400 });
    }

    const storage = GameStorage.create(params.platform);
    const game = await storage.getGame(params.gameId);
    if (!game) {
        logger.warn(`[action] Game not found: gameId=${params.gameId}`);
        return json(
            {
                error: 'Game not found',
                ...(isLocalNodeDev()
                    ? {
                          hint: 'No record in DO or KV. Run the WebSocket worker (npm run dev:websocket), or check that ACTIVE saves mirror to KV in local dev.'
                      }
                    : {})
            },
            { status: 404 }
        );
    }
    if (!game.gameState) {
        logger.warn(`[action] Game state not initialized: gameId=${params.gameId}`);
        return json({ error: 'Game state not initialized' }, { status: 500 });
    }

    if (game.status === 'ACTIVE') {
        return forwardActiveMutation(params.platform, params.gameId, client =>
            client.forwardAction(params.gameId, params.body)
        );
    }

    return json({ error: 'Game is not active' }, { status: 400 });
}
