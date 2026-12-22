import type { GameRecord } from '#lib/game/types.js';
import { createRedactedGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { gameRecordToLobbySummary } from '#lib/server/lobby/lobbySummary.js';
import { redactGameForApi } from '#lib/game/redact.js';

const GAME_IDENTIFIER = 'ethics-check';

type WireState = ReturnType<typeof redactGameForApi>['ethicsState'] & {
    status: GameRecord['status'];
    rematchGameId?: string;
    players: GameRecord['players'];
    maxPlayers: number;
    hostSlotIndex?: number;
};

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, WireState>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => {
        const redacted = redactGameForApi(game, null);
        return {
            ...redacted.ethicsState,
            status: game.status,
            players: game.players,
            maxPlayers: game.maxPlayers,
            hostSlotIndex: game.hostSlotIndex,
            ...(game.rematchGameId ? { rematchGameId: game.rematchGameId } : {})
        };
    },
    toLobbySummary: game => gameRecordToLobbySummary(game),
    wrapStartedPayload: true
});
