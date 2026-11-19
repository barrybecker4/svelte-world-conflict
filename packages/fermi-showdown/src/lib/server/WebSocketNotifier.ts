import type { GameRecord } from '#lib/game/types.js';
import { redactGameForApi } from '#lib/game/redact.js';
import { createRedactedGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { gameRecordToLobbySummary } from '#lib/server/lobby/lobbySummary.js';

const GAME_IDENTIFIER = 'fermi-showdown';

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, ReturnType<typeof redactGameForApi>>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => redactGameForApi(game, null),
    toLobbySummary: game => gameRecordToLobbySummary(game),
    wrapStartedPayload: true
});
