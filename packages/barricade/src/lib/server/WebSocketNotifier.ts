import type { BarricadeState, GameRecord } from '$lib/game/types';
import { createRedactedGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

const GAME_IDENTIFIER = 'barricade';

type WireState = BarricadeState & {
    status: GameRecord['status'];
};

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, WireState>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => ({
        ...game.barricade,
        status: game.status
    }),
    toLobbySummary: game => gameRecordToLobbySummary(game),
    wrapStartedPayload: true
});
