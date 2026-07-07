import type { GameRecord } from '$lib/game/types';
import { redactGameForApi } from '$lib/game/redact';
import {
    createGameNotifier,
    createLobbyNotifier,
    getWorkerHttpUrl,
    getLobbyGameId,
    isLocalDevelopment,
    notifyLobbyRosterChange
} from 'multiplayer-framework/shared';
import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { gameRecordToLobbySummary } from '$lib/server/lobby/lobbySummary';
import { GAME_IDENTIFIER } from '$lib/config/gameBranding';

const TIMEOUT = 3000;

function useLocalWorker(): boolean {
    const inBrowser = typeof window !== 'undefined';
    const inDevServer = !inBrowser && typeof process !== 'undefined' && process.env?.NODE_ENV === 'development';
    return !!WEBSOCKET_CONFIG.localHost && (isLocalDevelopment() || inDevServer);
}

function getWorkerUrl(): string {
    return getWorkerHttpUrl(WEBSOCKET_CONFIG, useLocalWorker());
}

async function sendLobbyMessage(message: LobbyUpdateMessage): Promise<void> {
    const workerUrl = getWorkerUrl();
    const body = JSON.stringify({ gameId: getLobbyGameId(GAME_IDENTIFIER), message });
    const res = await fetch(`${workerUrl}/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(TIMEOUT)
    });
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`WebSocket lobby notify failed: ${res.status} ${text}`);
    }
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
    sendLobbyMessage
});

function toWire(game: GameRecord): WireGame {
    return redactGameForApi(game, null);
}

export const WebSocketNotifications = {
    gameUpdate(game: GameRecord): Promise<void> {
        return gameNotifier.gameUpdate(game.gameId, toWire(game));
    },

    gameStarted(game: GameRecord): Promise<void> {
        const wire = toWire(game);
        return gameNotifier.gameStarted(game.gameId, { gameData: wire } as unknown as WireGame);
    },

    notifyLobbyRosterChange(game: GameRecord, started: boolean): Promise<void> {
        const wire = toWire(game);
        return notifyLobbyRosterChange({
            gameId: game.gameId,
            gameState: wire,
            started,
            gameNotifier: {
                gameUpdate: (gameId, gameState) => gameNotifier.gameUpdate(gameId, gameState),
                gameStarted: (gameId, gameState) =>
                    gameNotifier.gameStarted(gameId, { gameData: gameState } as unknown as WireGame)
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
