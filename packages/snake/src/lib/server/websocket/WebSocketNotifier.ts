import type { SnakeState, Player } from '#lib/game/entities/gameTypes.js';
import type { SnakeAction } from '#lib/game/actions/types.js';
import { createActionSyncGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import { gameRecordToLobbySummary } from '#lib/server/lobby/lobbySummary.js';

export const WebSocketNotifications = createActionSyncGameWebSocketNotifier<
    SnakeState,
    SnakeAction,
    GameRecord,
    Player
>({
    gameIdentifier: 'snake',
    websocketConfig: WEBSOCKET_CONFIG,
    toLobbySummary: gameRecordToLobbySummary
});
