/**
 * Action-sync arena WebSocket notifier (Tick Room games).
 * Sibling of createRedactedGameWebSocketNotifier — adds snapshot/action + playerJoined/Left.
 */

import type { BaseMessage } from '../protocol';
import type { LobbyGameSummary } from '../protocol';
import type { WebSocketConfig } from '../platform/config';
import { shouldUseLocalWebSocketWorker } from '../platform/config';
import { logger } from '../platform/logger';
import { createGameNotifier } from './gameNotifier';
import { createLobbyNotifier, getLobbyChannelId } from './lobbyNotifier';
import { notifyLobbyRosterChange } from './lobbyRosterNotify';

const DEFAULT_TIMEOUT = 3000;

export type ActionSyncGameRecord<TState> = {
    gameId: string;
    gameState?: TState;
};

export type CreateActionSyncGameWebSocketNotifierOptions<
    TState,
    TAction,
    TGame extends ActionSyncGameRecord<TState>,
    TPlayer = unknown
> = {
    gameIdentifier: string;
    websocketConfig: WebSocketConfig;
    toLobbySummary: (game: TGame) => LobbyGameSummary;
    timeout?: number;
};

async function withErrorHandling(type: string, fn: () => Promise<void>): Promise<void> {
    try {
        await fn();
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error(`[WebSocketNotifier] Failed to send ${type}: ${errorMessage}`);
        throw error;
    }
}

export function createActionSyncGameWebSocketNotifier<
    TState,
    TAction = unknown,
    TGame extends ActionSyncGameRecord<TState> = ActionSyncGameRecord<TState>,
    TPlayer = unknown
>(options: CreateActionSyncGameWebSocketNotifierOptions<TState, TAction, TGame, TPlayer>) {
    const timeout = options.timeout ?? DEFAULT_TIMEOUT;
    const useLocal = shouldUseLocalWebSocketWorker(options.websocketConfig);

    const gameNotifier = createGameNotifier<TState | { status: 'PENDING' | 'ACTIVE' | 'CLOSED' }, TAction>({
        config: options.websocketConfig,
        useLocal,
        timeout
    });

    const lobbyNotifier = createLobbyNotifier({
        gameIdentifier: options.gameIdentifier,
        config: options.websocketConfig,
        useLocal,
        timeout,
        toSummary: game => options.toLobbySummary(game as TGame),
        sendLobbyMessage: message =>
            gameNotifier.notify(getLobbyChannelId(options.gameIdentifier), message as BaseMessage)
    });

    return {
        gameSnapshot(gameId: string, gameState: TState, seq: number): Promise<void> {
            return withErrorHandling('gameSnapshot', () => gameNotifier.gameSnapshot(gameId, gameState, seq));
        },

        gameAction(gameId: string, seq: number, action: TAction): Promise<void> {
            return withErrorHandling('gameAction', () => gameNotifier.gameAction(gameId, seq, action));
        },

        gameUpdate(gameId: string, gameState: TState): Promise<void> {
            return withErrorHandling('gameUpdate', () => gameNotifier.gameUpdate(gameId, gameState));
        },

        gameStarted(gameId: string, gameState: TState): Promise<void> {
            return withErrorHandling('gameStarted', () => gameNotifier.gameStarted(gameId, gameState));
        },

        playerJoined(gameId: string, player: TPlayer): Promise<void> {
            return withErrorHandling('playerJoined', () =>
                gameNotifier.notify(gameId, {
                    type: 'playerJoined',
                    gameId,
                    player,
                    timestamp: Date.now()
                } as BaseMessage)
            );
        },

        playerLeft(gameId: string, playerId: string, game: unknown): Promise<void> {
            return withErrorHandling('playerLeft', () =>
                gameNotifier.notify(gameId, {
                    type: 'playerLeft',
                    gameId,
                    playerId,
                    gameData: game,
                    timestamp: Date.now()
                } as BaseMessage)
            );
        },

        lobbyGameCreated(game: TGame): Promise<void> {
            return lobbyNotifier.lobbyGameCreated(game);
        },

        lobbyGameUpdated(game: TGame): Promise<void> {
            return lobbyNotifier.lobbyGameUpdated(game);
        },

        lobbyGameRemoved(gameId: string): Promise<void> {
            return lobbyNotifier.lobbyGameRemoved(gameId);
        },

        async notifyLobbyClosed(gameId: string): Promise<void> {
            await Promise.all([
                lobbyNotifier.lobbyGameRemoved(gameId),
                gameNotifier.gameUpdate(gameId, { status: 'CLOSED' })
            ]);
        },

        async notifyLobbyRosterChange(game: TGame, started: boolean): Promise<void> {
            const state = game.gameState;
            // ADR 0011: always dual-channel (waiting-room `{gameId}` + lobby list), even when
            // PENDING games have no wire `gameState` yet. Clients refetch on gameUpdate.
            const wireState = state ?? { status: started ? ('ACTIVE' as const) : ('PENDING' as const) };

            await notifyLobbyRosterChange({
                gameId: game.gameId,
                gameState: wireState,
                started,
                gameNotifier: {
                    gameUpdate: (gameId, gameState) => gameNotifier.gameUpdate(gameId, gameState),
                    gameStarted: (gameId, gameState) => gameNotifier.gameStarted(gameId, gameState)
                },
                lobbyNotifier: {
                    // Prefer full GameRecord for lobby summary (not wire state alone).
                    lobbyGameUpdated: async () => lobbyNotifier.lobbyGameUpdated(game),
                    lobbyGameRemoved: id => lobbyNotifier.lobbyGameRemoved(id)
                }
            });
        }
    };
}

export type ActionSyncGameWebSocketNotifier<
    TState,
    TAction = unknown,
    TGame extends ActionSyncGameRecord<TState> = ActionSyncGameRecord<TState>,
    TPlayer = unknown
> = ReturnType<typeof createActionSyncGameWebSocketNotifier<TState, TAction, TGame, TPlayer>>;
