import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { PLAYER_COLORS } from '$lib/game/constants';
import { handleApiError } from '$lib/server/api-utils';
import { clearPendingPlayerSeat, type PlayerEventPayload } from 'multiplayer-framework/shared';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        const body = (await request.json()) as PlayerEventPayload;
        if (body.type !== 'disconnect') {
            return json({ ok: true });
        }

        const playerId = body.playerId;
        if (playerId === undefined || playerId === null) {
            return json({ ok: true });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const game = await storage.getGame(gameId);
        if (!game) {
            return json({ ok: true });
        }

        const { game: updatedGame, changed } = clearPendingPlayerSeat(game, String(playerId), slotIndex => ({
            slotIndex,
            name: '',
            color: PLAYER_COLORS[slotIndex] ?? PLAYER_COLORS[0]!,
            isAI: false
        }));

        if (!changed) {
            return json({ ok: true });
        }

        await storage.saveGame(updatedGame);
        await WebSocketNotifications.notifyLobbyRosterChange(updatedGame, false);

        return json({ ok: true });
    } catch (error) {
        return handleApiError(error, 'player event');
    }
};
