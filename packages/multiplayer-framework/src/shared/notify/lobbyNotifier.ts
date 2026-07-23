/**
 * Shared lobby WebSocket notifier for open-game list updates.
 *
 * Use alongside per-game `gameUpdate` / `gameStarted` notifies for in-session clients.
 * Lobby subscribers listen on `lobby-{gameIdentifier}` via useLobbyWebSocket.
 */

import type { WebSocketConfig } from '../platform/config';
import type { LobbyGameSummary, LobbyUpdateMessage } from '../protocol';
import { postNotification } from './transport';

/** Lobby channel id for open-game list subscribers (`lobby-{gameIdentifier}`). */
export function getLobbyChannelId(gameIdentifier: string): string {
    return `lobby-${gameIdentifier}`;
}

export interface CreateLobbyNotifierOptions {
    gameIdentifier: string;
    config: WebSocketConfig;
    toSummary: (game: unknown) => LobbyGameSummary;
    useLocal?: boolean;
    timeout?: number;
    /** Override when a game needs gzip, service auth, or env-bound worker URLs */
    sendLobbyMessage?: (message: LobbyUpdateMessage) => Promise<void>;
}

export interface LobbyNotifier {
    lobbyGameCreated(game: unknown): Promise<void>;
    lobbyGameUpdated(game: unknown): Promise<void>;
    lobbyGameRemoved(gameId: string): Promise<void>;
}

export function createLobbyNotifier(options: CreateLobbyNotifierOptions): LobbyNotifier {
    const { gameIdentifier, config, toSummary, useLocal, timeout, sendLobbyMessage } = options;

    async function notifyLobby(message: LobbyUpdateMessage): Promise<void> {
        if (sendLobbyMessage) {
            await sendLobbyMessage(message);
            return;
        }
        await postNotification({
            config,
            gameId: getLobbyChannelId(gameIdentifier),
            message,
            useLocal,
            timeout,
            onFailure: 'swallow'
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
