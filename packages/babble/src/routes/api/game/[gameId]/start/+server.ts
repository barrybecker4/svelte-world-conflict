import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { activateGameFromLobby, canHostStart } from '$lib/game/lobby/startFromLobby';
import { redactGameForSlot } from '$lib/game/redact';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerSlotIndex?: number };
        const slot = body.playerSlotIndex;

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        const game = await storage.getGame(gameId!);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (game.status !== 'PENDING') {
            return json({ error: 'Game already started' }, { status: 400 });
        }
        if (typeof slot !== 'number' || slot !== game.hostSlotIndex) {
            return json({ error: 'Only the host can start the game' }, { status: 403 });
        }
        if (!canHostStart(game)) {
            return json({ error: 'At least one player is required to start' }, { status: 400 });
        }

        const now = Date.now();
        activateGameFromLobby(game, now);

        await storage.saveGame(game);
        await GameStatsService.create(plat).recordGameStarted(game);

        await WebSocketNotifications.gameStarted(game);
        await WebSocketNotifications.gameUpdate(game);
        await WebSocketNotifications.lobbyGameRemoved(gameId!);

        return json({ success: true, game: redactGameForSlot(game, slot) });
    } catch (error) {
        return handleApiError(error, 'starting game');
    }
};
