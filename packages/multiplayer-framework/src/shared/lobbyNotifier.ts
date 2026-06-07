/**
 * Shared lobby WebSocket notifier for open-game list updates.
 *
 * Use alongside per-game `gameUpdate` / `gameStarted` notifies for in-session clients.
 * Lobby subscribers listen on `lobby-{gameIdentifier}` via useLobbyWebSocket.
 */

import type { WebSocketConfig } from './config';
import type { LobbyGameSummary, LobbyUpdateMessage } from './types';
import { getLobbyGameId, sendNotification } from './notifications';

export interface CreateLobbyNotifierOptions {
    gameIdentifier: string;
    config: WebSocketConfig;
    toSummary: (game: unknown) => LobbyGameSummary;
    useLocal?: boolean;
    timeout?: number;
}

export interface LobbyNotifier {
    lobbyGameCreated(game: unknown): Promise<void>;
    lobbyGameUpdated(game: unknown): Promise<void>;
    lobbyGameRemoved(gameId: string): Promise<void>;
}

export function createLobbyNotifier(options: CreateLobbyNotifierOptions): LobbyNotifier {
    const { gameIdentifier, config, toSummary, useLocal, timeout } = options;

    async function notifyLobby(message: LobbyUpdateMessage): Promise<void> {
        const lobbyGameId = getLobbyGameId(gameIdentifier);
        await sendNotification({
            config,
            gameId: lobbyGameId,
            message,
            useLocal,
            timeout
        });
    }

    return {
        async lobbyGameCreated(game: unknown): Promise<void> {
            await notifyLobby({
                type: 'lobbyUpdate',
                event: 'gameCreated',
                timestamp: Date.now(),
                game: toSummary(game)
            });
        },

        async lobbyGameUpdated(game: unknown): Promise<void> {
            const summary = toSummary(game);
            await notifyLobby({
                type: 'lobbyUpdate',
                event: 'gameUpdated',
                timestamp: Date.now(),
                gameId: summary.gameId,
                game: summary
            });
        },

        async lobbyGameRemoved(gameId: string): Promise<void> {
            await notifyLobby({
                type: 'lobbyUpdate',
                event: 'gameRemoved',
                timestamp: Date.now(),
                gameId
            });
        }
    };
}
