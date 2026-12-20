import type { WebSocketConfig } from '../platform/config';
import type { LobbyGameSummary } from '../protocol';
import { shouldUseLocalWebSocketWorker } from '../platform/config';
import { createGameNotifier } from './gameNotifier';
import { createLobbyNotifier } from './lobbyNotifier';
import { notifyLobbyRosterChange } from './lobbyRosterNotify';

const DEFAULT_TIMEOUT = 3000;

export type CreateRedactedGameWebSocketNotifierOptions<TGame extends { gameId: string }, TWire> = {
    gameIdentifier: string;
    websocketConfig: WebSocketConfig;
    toWire: (game: TGame) => TWire;
    toLobbySummary: (game: TGame) => LobbyGameSummary;
    timeout?: number;
    wrapStartedPayload?: boolean;
};

export function createRedactedGameWebSocketNotifier<TGame extends { gameId: string }, TWire>(
    options: CreateRedactedGameWebSocketNotifierOptions<TGame, TWire>
) {
    const timeout = options.timeout ?? DEFAULT_TIMEOUT;
    const useLocal = shouldUseLocalWebSocketWorker(options.websocketConfig);

    const gameNotifier = createGameNotifier<TWire | { status: 'CLOSED' }>({
        config: options.websocketConfig,
        useLocal,
        timeout
    });

    const lobbyNotifier = createLobbyNotifier({
        gameIdentifier: options.gameIdentifier,
        config: options.websocketConfig,
        toSummary: game => options.toLobbySummary(game as TGame),
        useLocal,
        timeout
    });

    function startedPayload(wire: TWire): TWire {
        if (!options.wrapStartedPayload) {
            return wire;
        }
        return { gameData: wire } as TWire;
    }

    return {
        gameUpdate(game: TGame): Promise<void> {
            return gameNotifier.gameUpdate(game.gameId, options.toWire(game));
        },

        gameStarted(game: TGame): Promise<void> {
            const wire = options.toWire(game);
            return gameNotifier.gameStarted(game.gameId, startedPayload(wire));
        },

        notifyLobbyRosterChange(game: TGame, started: boolean): Promise<void> {
            const wire = options.toWire(game);
            return notifyLobbyRosterChange({
                gameId: game.gameId,
                gameState: wire,
                started,
                gameNotifier: {
                    gameUpdate: (gameId, gameState) => gameNotifier.gameUpdate(gameId, gameState),
                    gameStarted: (gameId, gameState) =>
                        gameNotifier.gameStarted(
                            gameId,
                            options.wrapStartedPayload ? startedPayload(gameState) : gameState
                        )
                },
                lobbyNotifier: {
                    // Prefer full GameRecord for lobby summary (not wire state alone).
                    lobbyGameUpdated: async () => lobbyNotifier.lobbyGameUpdated(game),
                    lobbyGameRemoved: id => lobbyNotifier.lobbyGameRemoved(id)
                }
            });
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
        }
    };
}

export type RedactedGameWebSocketNotifier<TGame extends { gameId: string }> = ReturnType<
    typeof createRedactedGameWebSocketNotifier<TGame, unknown>
>;
