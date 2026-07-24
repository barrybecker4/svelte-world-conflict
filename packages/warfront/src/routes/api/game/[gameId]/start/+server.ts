import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { getHostSlotIndex, handleApiError, startGame } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json().catch(() => ({}))) as { playerSlotIndex?: number };
        const { playerSlotIndex } = body;

        if (typeof playerSlotIndex !== 'number') {
            return json({ error: 'playerSlotIndex is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(requirePlatform(platform));
        const gameRecord = await gameStorage.loadPendingGame(gameId);

        if (!gameRecord || gameRecord.status !== 'PENDING') {
            return json({ error: 'Game is not pending' }, { status: 400 });
        }

        const hostSlot = getHostSlotIndex(gameRecord.players);
        if (hostSlot === null || playerSlotIndex !== hostSlot) {
            return json({ error: 'Only the host can start the game' }, { status: 403 });
        }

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
