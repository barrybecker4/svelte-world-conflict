import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { activateGameFromLobby, isLobbyReadyToStart } from '$lib/game/lifecycle/phases';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as { hostSlotIndex?: number };
        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'PENDING') return json({ error: 'Game not in lobby' }, { status: 400 });
        if (body.hostSlotIndex !== game.hostSlotIndex) {
            return json({ error: 'Only the host can start' }, { status: 403 });
        }
        if (!isLobbyReadyToStart(game)) {
            return json({ error: 'Not all players have joined' }, { status: 400 });
        }

        activateGameFromLobby(game, Date.now());
        await storage.saveGame(game);
        await WebSocketNotifications.gameStarted(game);
        await WebSocketNotifications.gameUpdate(game);

        return json({ game });
    } catch (error) {
        return handleApiError(error, 'starting game');
    }
};
