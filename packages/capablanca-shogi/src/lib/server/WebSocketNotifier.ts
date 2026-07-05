import type { GameRecord } from '$lib/game/types';
import {
    createLobbyNotifier,
    getWorkerHttpUrl,
    getLobbyGameId,
    isLocalDevelopment,
    notifyLobbyRosterChange
} from 'multiplayer-framework/shared';
import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

const TIMEOUT = 3000;
const GAME_IDENTIFIER = 'capablanca-shogi';

function getWorkerUrl(): string {
    const inBrowser = typeof window !== 'undefined';
    const inDevServer = !inBrowser && typeof process !== 'undefined' && process.env?.NODE_ENV === 'development';
    const useLocal = !!WEBSOCKET_CONFIG.localHost && (isLocalDevelopment() || inDevServer);
    return getWorkerHttpUrl(WEBSOCKET_CONFIG, useLocal);
}

async function send(gameId: string, type: string, gameState: unknown): Promise<void> {
    const workerUrl = getWorkerUrl();
    const body = JSON.stringify({
        gameId,
        message: { type, gameState, timestamp: Date.now() }
    });
    const res = await fetch(`${workerUrl}/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(TIMEOUT)
    });
    if (!res.ok) {
        const text = await res.text();
        console.warn(`WebSocket notify ${type} failed: ${res.status} ${text}`);
    }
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
        console.warn(`WebSocket lobby notify failed: ${res.status} ${text}`);
    }
}

const lobbyNotifier = createLobbyNotifier({
    gameIdentifier: GAME_IDENTIFIER,
    config: WEBSOCKET_CONFIG,
    toSummary: (game) => {
        const g = game as GameRecord;
        return {
            gameId: g.gameId,
            status: g.status,
            playerCount: g.players.filter((p) => p.name).length,
            maxPlayers: 2,
            createdAt: g.createdAt,
            players: g.players
        };
    },
    sendLobbyMessage
});

export const WebSocketNotifications = {
    gameUpdate(game: GameRecord): Promise<void> {
        return send(game.gameId, 'gameUpdate', {
            ...game.gameState,
            status: game.status
        });
    },

    gameStarted(game: GameRecord): Promise<void> {
        return send(game.gameId, 'gameStarted', { gameData: game });
    },

    lobbyGameCreated(game: GameRecord): Promise<void> {
        return lobbyNotifier.lobbyGameCreated(game);
    },

    lobbyGameUpdated(game: GameRecord): Promise<void> {
        return lobbyNotifier.lobbyGameUpdated(game);
    },

    lobbyGameRemoved(gameId: string): Promise<void> {
        return lobbyNotifier.lobbyGameRemoved(gameId);
    },

    notifyLobbyRosterChange(game: GameRecord, started: boolean): Promise<void> {
        return notifyLobbyRosterChange({
            gameId: game.gameId,
            gameState: game,
            started,
            gameNotifier: {
                gameUpdate: () => WebSocketNotifications.gameUpdate(game),
                gameStarted: () => WebSocketNotifications.gameStarted(game)
            },
            lobbyNotifier
        });
    }
};
