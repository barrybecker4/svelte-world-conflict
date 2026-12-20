import type { CSCState, GameRecord } from '#lib/game/types.js';
import { createRedactedGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

const GAME_IDENTIFIER = 'capablanca-shogi';

type WireState = CSCState & { status: GameRecord['status'] };

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, WireState>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => ({ ...game.gameState, status: game.status }),
    toLobbySummary: game => ({
        gameId: game.gameId,
        roomCode: game.roomCode,
        status: game.status,
        playerCount: game.players.filter(p => p.name).length,
        maxPlayers: 2,
        createdAt: game.createdAt,
        players: game.players
    }),
    wrapStartedPayload: true
});
