import type { GameRecord, QuantumTTTState } from '#lib/game/types.js';
import { createRedactedGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { gameRecordToLobbySummary } from '#lib/server/lobby/lobbySummary.js';

const GAME_IDENTIFIER = 'quantum-tic-tac-toe';

type WireState = QuantumTTTState & {
    status: GameRecord['status'];
    rematchGameId?: string;
};

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, WireState>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => ({
        ...game.quantumState,
        status: game.status,
        ...(game.rematchGameId ? { rematchGameId: game.rematchGameId } : {})
    }),
    toLobbySummary: game => gameRecordToLobbySummary(game),
    wrapStartedPayload: true
});
