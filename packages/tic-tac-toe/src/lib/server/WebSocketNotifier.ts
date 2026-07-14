import type { GameRecord, TTTState } from '$lib/game/types';
import { createRedactedGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

const GAME_IDENTIFIER = 'tic-tac-toe';

type WireState = TTTState & { status: GameRecord['status'] };

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, WireState>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => ({ ...game.tttState, status: game.status }),
    toLobbySummary: game => gameRecordToLobbySummary(game),
    wrapStartedPayload: true
});
