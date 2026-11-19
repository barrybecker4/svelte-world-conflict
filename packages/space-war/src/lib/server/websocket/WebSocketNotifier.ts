import type { SpaceWarState, Player } from '#lib/game/entities/gameTypes.js';
import type { SpaceWarAction } from '#lib/game/actions/types.js';
import { createActionSyncGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import { gameRecordToLobbySummary } from '#lib/server/lobby/lobbySummary.js';

export const WebSocketNotifications = createActionSyncGameWebSocketNotifier<
    SpaceWarState,
    SpaceWarAction,
    GameRecord,
    Player
>({
    gameIdentifier: 'space-war',
    websocketConfig: WEBSOCKET_CONFIG,
    toLobbySummary: gameRecordToLobbySummary
});
