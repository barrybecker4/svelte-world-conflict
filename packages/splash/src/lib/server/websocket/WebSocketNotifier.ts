import type { SplashState, Player } from '$lib/game/entities/gameTypes';
import type { SplashAction } from '$lib/game/actions/types';
import { createActionSyncGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import type { GameRecord } from '$lib/server/storage/types';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

export const WebSocketNotifications = createActionSyncGameWebSocketNotifier<
    SplashState,
    SplashAction,
    GameRecord,
    Player
>({
    gameIdentifier: 'splash',
    websocketConfig: WEBSOCKET_CONFIG,
    toLobbySummary: gameRecordToLobbySummary
});
