import type { CSCState, GameRecord } from '#lib/game/types.js';
import { createRedactedGameWebSocketNotifier, gameRecordToNamedSeatLobbySummary } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

const GAME_IDENTIFIER = 'capablanca-shogi';

type WireState = CSCState & { status: GameRecord['status']; rematchGameId?: string };

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, WireState>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => ({
        ...game.gameState,
        status: game.status,
        ...(game.rematchGameId ? { rematchGameId: game.rematchGameId } : {})
    }),
    toLobbySummary: gameRecordToNamedSeatLobbySummary,
    wrapStartedPayload: true
});
