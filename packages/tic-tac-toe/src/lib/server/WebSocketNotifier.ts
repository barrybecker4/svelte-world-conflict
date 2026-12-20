import type { GameRecord, TTTState } from '#lib/game/types.js';
import { createRedactedGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { gameRecordToLobbySummary } from '#lib/server/lobby/lobbySummary.js';

const GAME_IDENTIFIER = 'tic-tac-toe';

type WireState = TTTState & { status: GameRecord['status']; rematchGameId?: string };

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, WireState>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => ({
        ...game.tttState,
        status: game.status,
        ...(game.rematchGameId ? { rematchGameId: game.rematchGameId } : {})
    }),
    toLobbySummary: game => gameRecordToLobbySummary(game),
    wrapStartedPayload: true
});
