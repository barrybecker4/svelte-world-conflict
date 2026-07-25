import type { TankBattleState, Player } from '$lib/game/entities/gameTypes';
import type { TankBattleAction } from '$lib/game/actions/types';
import { createActionSyncGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import type { GameRecord } from '$lib/server/storage/types';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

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
