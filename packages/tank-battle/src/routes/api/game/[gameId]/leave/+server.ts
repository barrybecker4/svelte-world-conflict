import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as { slotIndex?: number };
        const { slotIndex } = body;

        if (slotIndex === undefined) {
            return json({ error: 'Slot index required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(requirePlatform(platform));
        const success = await gameStorage.removePlayerFromGame(params.gameId, slotIndex);

        if (!success) {
            return json({ error: 'Failed to leave game' }, { status: 400 });
        }

        const gameRecord = await gameStorage.loadGame(params.gameId);
        if (gameRecord) {
            await WebSocketNotifications.playerLeft(params.gameId, String(slotIndex), gameRecord);
            if (gameRecord.status === 'PENDING') {
                await WebSocketNotifications.lobbyGameUpdated(gameRecord);
            }
        }

        return json({ success: true });
    } catch (error) {
        return handleApiError(error, 'leaving game');
    }
};
