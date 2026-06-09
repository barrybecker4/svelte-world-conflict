import { json } from '@sveltejs/kit';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/websocket/WebSocketNotifier';
import {
    handlePlayerSlotEvent,
    parsePlayerSlotEventRequest,
    shouldProcessPlayerSlotEvent
} from './playerSlotEvents';

export type PlayerEventBody = {
    playerId?: string;
    type?: string;
    event?: string;
};

export type PlayerEventRejectionContext = {
    gameId: string;
    type?: string;
    event?: string;
    playerId?: string;
    slot?: number;
    eventType?: string;
    gameStatus?: string;
};

function logPlayerEventRejection(reason: string, context: PlayerEventRejectionContext): void {
    console.error('player-event rejected', { reason, ...context });
}

export async function handlePlayerSlotEventRoute(
    gameId: string,
    body: PlayerEventBody,
    platform: App.Platform
): Promise<Response> {
    const parsed = parsePlayerSlotEventRequest(body);
    if (!parsed) {
        logPlayerEventRejection('invalid_body', {
            gameId,
            type: body.type,
            event: body.event,
            playerId: body.playerId
        });
        return json({ error: 'Invalid player event body' }, { status: 400 });
    }

    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game) {
        logPlayerEventRejection('game_not_found', {
            gameId,
            slot: parsed.slot,
            eventType: parsed.type
        });
        return json({ error: 'Game not found' }, { status: 404 });
    }

    if (!shouldProcessPlayerSlotEvent(game, parsed.slot)) {
        logPlayerEventRejection('slot_not_processable', {
            gameId,
            slot: parsed.slot,
            eventType: parsed.type,
            gameStatus: game.status
        });
        return json({ error: 'Player slot event not processable' }, { status: 409 });
    }

    const result = await handlePlayerSlotEvent(storage, gameId, game, parsed);
    if (!result.ok) {
        return handleApiError(result.error, 'player event');
    }
    if (result.notify && result.game) {
        await WebSocketNotifications.gameUpdate(result.game, wsNotifyEnv(platform));
    } else if (result.notify) {
        await WebSocketNotifications.gameUpdate(game, wsNotifyEnv(platform));
    }

    return json({ ok: true });
}
