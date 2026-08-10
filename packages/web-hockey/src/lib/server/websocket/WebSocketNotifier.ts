import type { WebHockeyState, Player } from '$lib/game/entities/gameTypes';
import type { WebHockeyAction } from '$lib/game/actions/types';
import { createActionSyncGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import type { GameRecord } from '$lib/server/storage/types';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

export const WebSocketNotifications = createActionSyncGameWebSocketNotifier<
    WebHockeyState,
    WebHockeyAction,
    GameRecord,
    Player
>({
    gameIdentifier: 'web-hockey',
    websocketConfig: WEBSOCKET_CONFIG,
    toLobbySummary: gameRecordToLobbySummary
});
