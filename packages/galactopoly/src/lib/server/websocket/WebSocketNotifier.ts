/**
 * WebSocket notification service for Galactopoly.
 * Lobby channel uses createRedactedGameWebSocketNotifier; gameUpdate uses the
 * factory (GameRecord wire). gameStarted takes GalactopolyGameStateData and
 * action-sync extras stay on createGameNotifier.
 */

import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import type { GalactopolyWireAction } from '#lib/game/actions/types.js';
import type { ReduceGalactopolyResult } from '#lib/game/actions/reduce.js';
import {
    createGameNotifier,
    createRedactedGameWebSocketNotifier,
    logger,
    type BaseMessage
} from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import { gameRecordToLobbySummary } from '#lib/server/lobby/lobbySummary.js';

const GAME_IDENTIFIER = 'galactopoly';
/** Lobby DO cold starts on Pages can exceed the default 3s */
const TIMEOUT_MS = 8000;

const redacted = createRedactedGameWebSocketNotifier<GameRecord, GameRecord>({
    gameIdentifier: GAME_IDENTIFIER,
    websocketConfig: WEBSOCKET_CONFIG,
    toWire: game => ({ ...game, hostSlotIndex: game.players.find(p => !p.isAI)?.slotIndex }),
    toLobbySummary: game => gameRecordToLobbySummary(game),
    timeout: TIMEOUT_MS,
    // gameStarted wire is GalactopolyGameStateData (not GameRecord); handled below
    wrapStartedPayload: false
});

const gameNotifier = createGameNotifier<GalactopolyGameStateData, GalactopolyWireAction>({
    config: WEBSOCKET_CONFIG,
    timeout: TIMEOUT_MS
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
    gameAction: (gameId: string, seq: number, action: GalactopolyWireAction) =>
        withErrorHandling('gameAction', () => gameNotifier.gameAction(gameId, seq, action)),

    gameSnapshot: (
        gameId: string,
        gameState: GalactopolyGameStateData,
        seq: number,
        presentation?: ReduceGalactopolyResult
    ) => {
        if (presentation) {
            return withErrorHandling('gameSnapshot', () =>
                gameNotifier.notify(gameId, {
                    type: 'gameSnapshot',
                    gameId,
                    gameState,
                    seq,
                    presentation,
                    timestamp: Date.now()
                } as BaseMessage)
            );
        }
        return withErrorHandling('gameSnapshot', () => gameNotifier.gameSnapshot(gameId, gameState, seq));
    },

    playerJoined: (gameId: string, game: GameRecord) =>
        withErrorHandling('playerJoined', () =>
            gameNotifier.notify(gameId, {
                type: 'playerJoined',
                gameId,
                gameState: game,
                timestamp: Date.now()
            } as BaseMessage)
        ),

    gameUpdate: (_gameId: string, game: GameRecord) => redacted.gameUpdate(game),

    playerLeft: (gameId: string, playerId: string, game: GameRecord) =>
        withErrorHandling('playerLeft', () =>
            gameNotifier.notify(gameId, {
                type: 'playerLeft',
                gameId,
                playerId,
                gameState: game,
                timestamp: Date.now()
            } as BaseMessage)
        ),

    gameStarted: (gameId: string, gameState: GalactopolyGameStateData) =>
        withErrorHandling('gameStarted', () => gameNotifier.gameStarted(gameId, gameState)),

    lobbyGameCreated: redacted.lobbyGameCreated,
    lobbyGameUpdated: redacted.lobbyGameUpdated,
    lobbyGameRemoved: redacted.lobbyGameRemoved,
    notifyLobbyRosterChange: redacted.notifyLobbyRosterChange
};
