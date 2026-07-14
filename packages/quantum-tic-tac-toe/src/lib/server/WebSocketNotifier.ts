import type { GameRecord, QuantumTTTState } from '$lib/game/types';
import { createRedactedGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

const GAME_IDENTIFIER = 'quantum-tic-tac-toe';

type WireState = QuantumTTTState & { status: GameRecord['status'] };

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, WireState>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => ({ ...game.quantumState, status: game.status }),
    toLobbySummary: game => gameRecordToLobbySummary(game),
    wrapStartedPayload: true
});
