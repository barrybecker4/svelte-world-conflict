import type { Player, GameStateData } from '#lib/game/state/GameState.js';
import type { GameRecord } from '../storage/GameStorage';
import type { WorldConflictAction } from '#lib/game/actions/types.js';
import {
    createGameNotifier,
    createRedactedGameWebSocketNotifier,
    logger,
    type BaseMessage
} from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { gameRecordToLobbySummary, pendingHost } from '#lib/server/lobby/lobbySummary.js';

const GAME_IDENTIFIER = 'world-conflict';

/** Wire payload for gameUpdate / gameStarted (nested under message.gameState). */
type GameDataWire = { gameData: GameRecord };

const redacted = createRedactedGameWebSocketNotifier<GameRecord, GameDataWire>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => ({ gameData: { ...game, hostSlotIndex: pendingHost(game)?.slotIndex } }),
    toLobbySummary: game => gameRecordToLobbySummary(game),
    // Both gameUpdate and gameStarted already send { gameData: game } via toWire
    wrapStartedPayload: false
});

const gameNotifier = createGameNotifier<GameStateData, WorldConflictAction>({
    config: WEBSOCKET_CONFIG
});

async function withErrorHandling(type: string, fn: () => Promise<void>): Promise<void> {
    try {
        await fn();
    } catch (error) {
        logger.error(`[WebSocketNotifier] Failed to send ${type}:`, error instanceof Error ? error.message : error);
    }
}

export const WebSocketNotifications = {
    gameAction: (gameId: string, seq: number, action: WorldConflictAction) =>
        withErrorHandling('gameAction', () => gameNotifier.gameAction(gameId, seq, action)),

    gameSnapshot: (gameId: string, gameState: GameStateData, seq: number) =>
        withErrorHandling('gameSnapshot', () => gameNotifier.gameSnapshot(gameId, gameState, seq)),

    playerJoined: (gameId: string, player: Player, game: GameRecord) =>
        withErrorHandling('playerJoined', () =>
            gameNotifier.notify(gameId, {
                type: 'playerJoined',
                gameState: { player, gameData: game },
                timestamp: Date.now()
            } as BaseMessage)
        ),

    gameUpdate: (_gameId: string, game: GameRecord) => redacted.gameUpdate(game),

    playerLeft: (gameId: string, playerId: string, game: GameRecord) =>
        withErrorHandling('playerLeft', () =>
            gameNotifier.notify(gameId, {
                type: 'playerLeft',
                gameState: { playerId, gameData: game },
                timestamp: Date.now()
            } as BaseMessage)
        ),

    gameStarted: (_gameId: string, game: GameRecord) => redacted.gameStarted(game),

    gameEnded: (gameId: string, game: GameRecord, winner?: Player) =>
        withErrorHandling('gameEnded', () =>
            gameNotifier.notify(gameId, {
                type: 'gameEnded',
                gameState: { gameData: game, winner },
                timestamp: Date.now()
            } as BaseMessage)
        ),

    lobbyGameCreated: redacted.lobbyGameCreated,
    lobbyGameUpdated: redacted.lobbyGameUpdated,
    lobbyGameRemoved: redacted.lobbyGameRemoved,
    notifyLobbyRosterChange: redacted.notifyLobbyRosterChange
};
