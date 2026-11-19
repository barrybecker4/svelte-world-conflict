import type { GameRecord, CodeCrackerState } from '#lib/game/types.js';
import { createRedactedGameWebSocketNotifier } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { gameRecordToLobbySummary } from '#lib/server/lobby/lobbySummary.js';
import { redactGameForSlot } from '#lib/game/redact.js';

const GAME_IDENTIFIER = 'code-cracker';

type WireState = CodeCrackerState & { status: GameRecord['status'] };

export const WebSocketNotifications = createRedactedGameWebSocketNotifier<GameRecord, WireState>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => {
        const redacted = redactGameForSlot(game, null);
        return { ...redacted.codeCracker, status: game.status };
    },
    toLobbySummary: game => gameRecordToLobbySummary(game),
    wrapStartedPayload: true
});
