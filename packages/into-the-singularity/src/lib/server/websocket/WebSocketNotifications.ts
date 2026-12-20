/**
 * WebSocket notification service for Into the Singularity
 * Handles sending notifications to connected clients via the WebSocket worker
 */

import { gzipSync } from 'node:zlib';
import type { GameStateData, GameRecord, GameState, PlayerRecord } from '#lib/game/types.js';
import type {
    BaseMessage,
    GameUpdateMessage,
    NotificationPayload,
    LobbyUpdateMessage,
    LobbyGameSummary
} from 'multiplayer-framework/shared';
import {
    createLobbyNotifier,
    getLobbyChannelId,
    getWorkerHttpUrl,
    isLocalDevelopment,
    logger
} from 'multiplayer-framework/shared';
import {
    broadcastGameAction as doBroadcastGameAction,
    broadcastGameSnapshot as doBroadcastGameSnapshot
} from './gameBroadcast';
import type { SingularityWireAction } from '#lib/game/actions/types.js';
import type { ReduceSingularityResult } from '#lib/game/actions/reduce.js';
import { isConnectionError } from '../networkUtils';
import { isLocalNodeDev } from '../runtimeUtils';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { serializeGameStateForBroadcast } from '#lib/game/state/gameStateSerializer.js';
import { getWinnerCompanyName } from '#lib/server/game/lifecycle/getWinnerCompanyName.js';
import { MAX_PLAYERS_LIMIT } from '#lib/game/constants/index.js';

function shouldUseLocalWorker(): boolean {
    const browserLocal = isLocalDevelopment();
    const nodeLocal = isLocalNodeDev();
    return (browserLocal || nodeLocal) && !!WEBSOCKET_CONFIG.localHost;
}

const WORKER_URL = getWorkerHttpUrl(WEBSOCKET_CONFIG, shouldUseLocalWorker());

// Timeout for WebSocket notifications (generous to tolerate DO cold start, large payloads)
const NOTIFICATION_TIMEOUT_MS = 6000;

/**
 * Send a notification to all connected clients for a game
 */
async function notifyClients<TMessage extends BaseMessage>(gameId: string, message: TMessage): Promise<void> {
    let bodySizeKB = 0;
    try {
        const url = `${WORKER_URL}/notify?gameId=${encodeURIComponent(gameId)}`;
        const payload: NotificationPayload<TMessage> = {
            gameId,
            message
        };

        const body = JSON.stringify(payload);
        bodySizeKB = Math.round(Buffer.byteLength(body, 'utf8') / 1024);

        // Log large payloads for debugging
        if (bodySizeKB > 1000) {
            logger.warn(`Large notification payload for game ${gameId}: ${bodySizeKB}KB`);
        }

        const response = await postGzipNotification(url, body);

        if (!response.ok) {
            const errorText = await response.text();
            logger.error(`WebSocket worker error for game ${gameId}: ${response.status} - ${errorText}`);
        }
    } catch (error) {
        // Distinguish timeout/connection errors (expected when worker isn't running) from other errors
        if (isConnectionError(error)) {
            // Log at debug level for expected connection issues (worker not running in local dev)
            // Only log at warn for large payloads which might indicate a real issue
            if (bodySizeKB > 100) {
                logger.warn(
                    `Notification connection issue for game ${gameId} (payload: ${bodySizeKB}KB) - worker may not be running`
                );
            } else {
                logger.debug(`Notification skipped for game ${gameId} - worker not available (expected in local dev)`);
            }
        } else {
            logger.error(`Failed to notify clients for game ${gameId}:`, error);
        }
        // Don't throw - notification failures shouldn't break the API
    }
}

/**
 * Notify clients of a game state update.
 * Uses trimmed history for broadcast to keep worker heap under ~128MB limit.
 */
async function gameUpdate(game: GameRecord): Promise<void> {
    if (game.status === 'PENDING' || (game.status === 'COMPLETED' && !game.gameState)) {
        return notifyClients(game.gameId, {
            type: 'gameUpdate',
            gameId: game.gameId,
            gameState: gameRecordToLobbySummary(game)
        });
    }
    if (!game.gameState) {
        logger.warn(`Cannot send game update for game ${game.gameId} - no game state`);
        return;
    }

    const humanPlayerIds = new Set(game.players.filter(p => !p.isAI).map(p => p.playerId));

    const gameStateData = serializeGameStateForBroadcast(
        game.gameState,
        humanPlayerIds.size > 0 ? humanPlayerIds : undefined
    );
    const winnerCompanyName = game.winnerCompanyId ? getWinnerCompanyName(game) : null;
    const message: GameUpdateMessage<GameStateData> & {
        status?: string;
        winnerCompanyId?: string;
        winnerCompanyName?: string;
        endReason?: string;
        lastUpdateAt?: number;
        players: typeof game.players;
        rematchGameId?: string;
    } = {
        type: 'gameUpdate',
        gameId: game.gameId,
        gameState: gameStateData,
        lastUpdateAt: game.lastUpdateAt,
        players: game.players,
        ...(game.rematchGameId ? { rematchGameId: game.rematchGameId } : {}),
        ...(game.status && { status: game.status }),
        ...(game.winnerCompanyId && { winnerCompanyId: game.winnerCompanyId }),
        ...(winnerCompanyName && { winnerCompanyName }),
        ...(game.endReason && { endReason: game.endReason })
    };

    await notifyClients(game.gameId, message);
}

/**
 * Notify clients that a game has started.
 * Uses trimmed history so worker heap stays under ~128MB limit.
 */
async function gameStarted(gameId: string, game: GameRecord): Promise<void> {
    if (!game.gameState) {
        logger.warn(`Cannot send game started for game ${gameId} - no game state`);
        return;
    }

    const humanPlayerIds = new Set(game.players.filter(p => !p.isAI).map(p => p.playerId));

    const gameStateData = serializeGameStateForBroadcast(
        game.gameState,
        humanPlayerIds.size > 0 ? humanPlayerIds : undefined
    );
    const message = {
        type: 'gameStarted' as const,
        gameId,
        gameState: gameStateData
    };

    await notifyClients(gameId, message);
}

/**
 * Notify clients that a player has joined
 */
async function playerJoined(gameId: string, game: GameRecord): Promise<void> {
    // For PENDING games, ship roster + config. `gameState` is required so the shared
    // WebSocket MessageHandler invokes onPlayerJoined (it only passes message.gameState).
    const pendingSnapshot = {
        players: game.players,
        roomCode: game.roomCode,
        pendingConfiguration: game.pendingConfiguration
    };
    const message = {
        type: 'playerJoined' as const,
        gameId,
        gameState: pendingSnapshot as unknown as GameStateData
    };

    await notifyClients(gameId, message);
}

/**
 * Notify all clients that a game has ended (dedicated message so all players receive it).
 * Call when game status becomes COMPLETED (year limit, last standing, etc.).
 */
async function gameEnded(gameId: string, game: GameRecord): Promise<void> {
    const winnerCompanyName = getWinnerCompanyName(game);
    const message = {
        type: 'gameEnded' as const,
        gameId,
        gameState: {
            status: game.status,
            winnerCompanyId: game.winnerCompanyId,
            winnerCompanyName: winnerCompanyName ?? undefined,
            endReason: game.endReason
        }
    };

    await notifyClients(gameId, message);
}

/**
 * Notify clients that a player has left
 */
async function playerLeft(gameId: string, playerId: string, game: GameRecord): Promise<void> {
    // For PENDING games, send pending configuration with updated player list
    const message = {
        type: 'playerLeft' as const,
        gameId,
        playerId,
        players: game.players,
        roomCode: game.roomCode,
        pendingConfiguration: game.pendingConfiguration
    };

    await notifyClients(gameId, message);
}

function gameRecordToLobbySummary(
    gameRecord: GameRecord
): LobbyGameSummary & { hostSlotIndex?: number; rematchArrivedSlots?: number[]; rematchGameId?: string } {
    const slotsLen = gameRecord.pendingConfiguration?.playerSlots?.length;
    const configMax = gameRecord.gameState?.config?.maxPlayers;
    return {
        gameId: gameRecord.gameId,
        roomCode: gameRecord.roomCode,
        hostSlotIndex: gameRecord.players.find(p => !p.isAI)?.slotIndex,
        status: gameRecord.status,
        playerCount: gameRecord.players.length,
        maxPlayers: slotsLen ?? configMax ?? MAX_PLAYERS_LIMIT,
        createdAt: gameRecord.createdAt,
        players: gameRecord.players,
        pendingConfiguration: gameRecord.pendingConfiguration,
        rematchArrivedSlots: gameRecord.rematchArrivedSlots,
        rematchGameId: gameRecord.rematchGameId
    };
}

async function notifyLobby(message: LobbyUpdateMessage): Promise<void> {
    const lobbyChannelId = getLobbyChannelId('into-the-singularity');
    try {
        const url = `${WORKER_URL}/notify?gameId=${encodeURIComponent(lobbyChannelId)}`;
        const payload: NotificationPayload<LobbyUpdateMessage> = { gameId: lobbyChannelId, message };
        const body = JSON.stringify(payload);
        const response = await postGzipNotification(url, body);
        if (!response.ok) {
            logger.warn('Lobby notify failed:', response.status, await response.text());
        }
    } catch (err) {
        logger.warn('Lobby notify error (worker may be down):', err);
    }
}

const itsLobbyNotifier = createLobbyNotifier({
    gameIdentifier: 'into-the-singularity',
    config: WEBSOCKET_CONFIG,
    toSummary: game => gameRecordToLobbySummary(game as GameRecord),
    sendLobbyMessage: notifyLobby
});

async function lobbyGameCreated(gameRecord: GameRecord): Promise<void> {
    await itsLobbyNotifier.lobbyGameCreated(gameRecord);
}

async function lobbyGameUpdated(gameRecord: GameRecord): Promise<void> {
    await itsLobbyNotifier.lobbyGameUpdated(gameRecord);
}

async function lobbyGameRemoved(gameId: string): Promise<void> {
    await itsLobbyNotifier.lobbyGameRemoved(gameId);
}

async function postGzipNotification(url: string, body: string): Promise<Response> {
    const compressed = gzipSync(Buffer.from(body, 'utf8'));
    return fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
        body: compressed,
        signal: AbortSignal.timeout(NOTIFICATION_TIMEOUT_MS)
    });
}

/**
 * Broadcast an action-sync `gameAction` message (ADR 0009).
 */
async function gameAction(
    game: GameRecord,
    action: SingularityWireAction,
    result: ReduceSingularityResult
): Promise<void> {
    if (!game.gameState) return;
    await doBroadcastGameAction(game.gameId, game.gameState, action, result);
}

/**
 * Broadcast a `gameSnapshot` checkpoint (join, reconnect, game end).
 */
async function gameSnapshot(game: GameRecord): Promise<void> {
    if (!game.gameState) return;
    await doBroadcastGameSnapshot(game.gameId, game.gameState, game.players);
}

/**
 * Export as an object to match the import pattern used in routes
 */
export const WebSocketNotifications = {
    gameUpdate,
    gameAction,
    gameSnapshot,
    gameStarted,
    gameEnded,
    playerJoined,
    playerLeft,
    lobbyGameCreated,
    lobbyGameUpdated,
    lobbyGameRemoved
};
