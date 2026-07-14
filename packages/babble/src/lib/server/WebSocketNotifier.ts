import type { GameRecord } from '$lib/game/types';
import { redactGameForSlot } from '$lib/game/redact';
import { createRedactedGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

const GAME_IDENTIFIER = 'babble';

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, ReturnType<typeof redactGameForSlot>>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => redactGameForSlot(game, null),
    toLobbySummary: game => gameRecordToLobbySummary(game),
    wrapStartedPayload: true
});
