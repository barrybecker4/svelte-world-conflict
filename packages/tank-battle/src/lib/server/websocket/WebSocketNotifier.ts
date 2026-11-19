import type { TankBattleState, Player } from '#lib/game/entities/gameTypes.js';
import type { TankBattleAction } from '#lib/game/actions/types.js';
import { createActionSyncGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import { gameRecordToLobbySummary } from '#lib/server/lobby/lobbySummary.js';

export const WebSocketNotifications = createActionSyncGameWebSocketNotifier<
    TankBattleState,
    TankBattleAction,
    GameRecord,
    Player
>({
    gameIdentifier: 'tank-battle',
    websocketConfig: WEBSOCKET_CONFIG,
    toLobbySummary: gameRecordToLobbySummary
});
