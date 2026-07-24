import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, startGame } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;
        const gameStorage = GameStorage.create(requirePlatform(platform));
        const result = await startGame(gameId, gameStorage);

        if (!result.success || !result.game) {
            return json({ error: 'Failed to start game' }, { status: 400 });
        }

        await WebSocketNotifications.notifyLobbyRosterChange(result.game, true);

        return json({ success: true, gameState: result.gameState });
    } catch (error) {
        return handleApiError(error, 'starting game');
    }
};
