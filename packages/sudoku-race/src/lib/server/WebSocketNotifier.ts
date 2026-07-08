import type { GameRecord } from '$lib/game/types';
import { redactGameForApi } from '$lib/game/redact';
import {
    createGameNotifier,
    createLobbyNotifier,
    isLocalDevelopment,
    notifyLobbyRosterChange
} from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';
import { GAME_IDENTIFIER } from '$lib/config/gameBranding';

const TIMEOUT = 3000;

function useLocalWorker(): boolean {
    const inBrowser = typeof window !== 'undefined';
    const inDevServer = !inBrowser && typeof process !== 'undefined' && process.env?.NODE_ENV === 'development';
    return !!WEBSOCKET_CONFIG.localHost && (isLocalDevelopment() || inDevServer);
}

type WireGame = ReturnType<typeof redactGameForApi>;

const gameNotifier = createGameNotifier<WireGame>({
    config: WEBSOCKET_CONFIG,
    useLocal: useLocalWorker(),
    timeout: TIMEOUT
});

const lobbyNotifier = createLobbyNotifier({
    gameIdentifier: GAME_IDENTIFIER,
    config: WEBSOCKET_CONFIG,
    toSummary: game => gameRecordToLobbySummary(game as GameRecord),
    useLocal: useLocalWorker(),
    timeout: TIMEOUT
});

function toWire(game: GameRecord): WireGame {
    return redactGameForApi(game, null);
}

export const WebSocketNotifications = {
    gameUpdate(game: GameRecord): Promise<void> {
        return gameNotifier.gameUpdate(game.gameId, toWire(game));
    },

    gameStarted(game: GameRecord): Promise<void> {
        return gameNotifier.gameStarted(game.gameId, toWire(game));
    },

    notifyLobbyRosterChange(game: GameRecord, started: boolean): Promise<void> {
        const wire = toWire(game);
        return notifyLobbyRosterChange({
            gameId: game.gameId,
            gameState: wire,
            started,
            gameNotifier: {
                gameUpdate: (gameId, gameState) => gameNotifier.gameUpdate(gameId, gameState),
                gameStarted: (gameId, gameState) => gameNotifier.gameStarted(gameId, gameState)
            },
            lobbyNotifier
        });
    },

    lobbyGameCreated(game: GameRecord): Promise<void> {
        return lobbyNotifier.lobbyGameCreated(game);
    },

    lobbyGameUpdated(game: GameRecord): Promise<void> {
        return lobbyNotifier.lobbyGameUpdated(game);
    },

    lobbyGameRemoved(gameId: string): Promise<void> {
        return lobbyNotifier.lobbyGameRemoved(gameId);
    }
};
