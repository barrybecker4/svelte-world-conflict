/**
 * WebSocket notification service for Galactic Conflict.
 * Lobby channel uses createRedactedGameWebSocketNotifier; game channel keeps
 * (gameId, state) signatures and action-sync extras via createGameNotifier.
 */

import type { GalacticGameStateData, Player } from '#lib/game/entities/gameTypes.js';
import type { GalacticConflictAction } from '#lib/game/actions/types.js';
import {
    createGameNotifier,
    createRedactedGameWebSocketNotifier,
    logger,
    type BaseMessage
} from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import { gameRecordToLobbySummary } from '#lib/server/lobby/lobbySummary.js';

const GAME_IDENTIFIER = 'galactic-conflict';

const redacted = createRedactedGameWebSocketNotifier<GameRecord, GameRecord>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => game,
    toLobbySummary: game => gameRecordToLobbySummary(game),
    wrapStartedPayload: false
});

const gameNotifier = createGameNotifier<GalacticGameStateData, GalacticConflictAction>({
    config: WEBSOCKET_CONFIG
});

async function withErrorHandling(type: string, fn: () => Promise<void>): Promise<void> {
    try {
        await fn();
    } catch (error) {
        logger.error(`[WebSocketNotifier] Failed to send ${type}:`, error instanceof Error ? error.message : error);
        throw error;
    }
}

export const WebSocketNotifications = {
    gameAction: (gameId: string, seq: number, action: GalacticConflictAction) =>
        withErrorHandling('gameAction', () => gameNotifier.gameAction(gameId, seq, action)),

    gameSnapshot: (gameId: string, gameState: GalacticGameStateData, seq: number) =>
        withErrorHandling('gameSnapshot', () => gameNotifier.gameSnapshot(gameId, gameState, seq)),

    // Callers pass live GalacticGameStateData, not GameRecord — keep createGameNotifier wire.
    gameUpdate: (gameId: string, gameState: GalacticGameStateData) =>
        withErrorHandling('gameUpdate', () => gameNotifier.gameUpdate(gameId, gameState)),

    playerJoined: (gameId: string, player: Player) =>
        withErrorHandling('playerJoined', () =>
            gameNotifier.notify(gameId, {
                type: 'playerJoined',
                gameId,
                player,
                timestamp: Date.now()
            } as BaseMessage)
        ),

    playerLeft: (gameId: string, playerId: string, game: GameRecord) =>
        gameNotifier.notify(gameId, {
            type: 'playerLeft',
            gameId,
            playerId,
            gameData: game,
            timestamp: Date.now()
        } as BaseMessage),

    gameStarted: (gameId: string, gameState: GalacticGameStateData) =>
        withErrorHandling('gameStarted', () => gameNotifier.gameStarted(gameId, gameState)),

    lobbyGameCreated: redacted.lobbyGameCreated,
    lobbyGameUpdated: redacted.lobbyGameUpdated,
    lobbyGameRemoved: redacted.lobbyGameRemoved,
    pendingGameUpdate: redacted.gameUpdate,
    notifyLobbyRosterChange: redacted.notifyLobbyRosterChange
};
