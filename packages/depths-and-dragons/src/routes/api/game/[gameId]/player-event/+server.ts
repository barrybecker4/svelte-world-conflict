import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/websocket/WebSocketNotifier';
import {
    handlePlayerSlotEvent,
    parsePlayerSlotEventRequest,
    shouldProcessPlayerSlotEvent
} from '$lib/server/players/playerSlotEvents';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as {
            playerId?: string;
            type?: string;
            event?: string;
        };
        const parsed = parsePlayerSlotEventRequest(body);
        if (!parsed) return json({ ok: true });

        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ ok: true });
        if (!shouldProcessPlayerSlotEvent(game, parsed.slot)) return json({ ok: true });

        const result = await handlePlayerSlotEvent(storage, params.gameId, game, parsed);
        if (!result.ok) {
            return handleApiError(result.error, 'player event');
        }
        if (result.notify && result.game) {
            await WebSocketNotifications.gameUpdate(result.game, wsNotifyEnv(platform));
        } else if (result.notify) {
            await WebSocketNotifications.gameUpdate(game, wsNotifyEnv(platform));
        }

        return json({ ok: true });
    } catch (error) {
        return handleApiError(error, 'player event');
    }
};
