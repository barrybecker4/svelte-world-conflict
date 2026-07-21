import type { GameRecord } from '$lib/game/types';
import { redactGameForApi } from '$lib/game/wire/redact';
import { createRedactedGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';
import { GAME_IDENTIFIER } from '$lib/config/gameBranding';

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, ReturnType<typeof redactGameForApi>>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    // Broadcast uses forSlot null (hides all private wrongs). Clients refetch with their seat.
    toWire: game => redactGameForApi(game, null),
    toLobbySummary: game => gameRecordToLobbySummary(game)
});
