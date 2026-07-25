import type { WarfrontState, Player } from '$lib/game/entities/gameTypes';
import type { WarfrontAction } from '$lib/game/actions/types';
import { createActionSyncGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import type { GameRecord } from '$lib/server/storage/types';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

export const WebSocketNotifications = createActionSyncGameWebSocketNotifier<
    WarfrontState,
    WarfrontAction,
    GameRecord,
    Player
>({
    gameIdentifier: 'warfront',
    websocketConfig: WEBSOCKET_CONFIG,
    toLobbySummary: gameRecordToLobbySummary
});
