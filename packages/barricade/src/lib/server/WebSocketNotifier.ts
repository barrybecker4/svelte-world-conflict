import type { BarricadeState, GameRecord } from '$lib/game/types';
import { createRedactedGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';

const GAME_IDENTIFIER = 'barricade';

type WireState = BarricadeState & {
    status: GameRecord['status'];
    rematchGameId?: string;
    turnEndsAt?: number | null;
    lastUpdateAt?: number;
};

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, WireState>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => ({
        ...game.barricade,
        status: game.status,
        turnEndsAt: game.turnEndsAt ?? null,
        lastUpdateAt: game.lastUpdateAt,
        ...(game.rematchGameId ? { rematchGameId: game.rematchGameId } : {})
    }),
    toLobbySummary: game => gameRecordToLobbySummary(game),
    wrapStartedPayload: true
});
