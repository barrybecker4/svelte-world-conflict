/**
 * Shared game WebSocket notifier for session updates (gameUpdate, gameAction, etc.).
 */

import type { WebSocketConfig } from './config';
import { sendNotification } from './notifications';
import type {
    BaseMessage,
    GameEndedMessage,
    GameStartedMessage,
    GameUpdateMessage,
    PlayerJoinedMessage
} from './types';
import type { GameActionMessage, GameSnapshotMessage } from './sync/types';

export interface CreateGameNotifierOptions {
    config: WebSocketConfig;
    useLocal?: boolean;
    timeout?: number;
    /** Override worker URL (e.g. tank-battle room worker vs shared worker) */
    workerUrl?: string;
}

export interface GameNotifier<TGameState = unknown, TAction = unknown> {
    notify(gameId: string, message: BaseMessage): Promise<void>;
    gameUpdate(gameId: string, gameState: TGameState, opts?: { lastUpdateAt?: number; seq?: number }): Promise<void>;
    gameSnapshot(
        gameId: string,
        gameState: TGameState,
        seq: number,
        opts?: { lastUpdateAt?: number }
    ): Promise<void>;
    gameAction(
        gameId: string,
        seq: number,
        action: TAction,
        opts?: { lastUpdateAt?: number }
    ): Promise<void>;
    gameStarted(gameId: string, gameState: TGameState, opts?: { lastUpdateAt?: number }): Promise<void>;
    gameEnded(gameId: string, gameState: TGameState, opts?: { lastUpdateAt?: number }): Promise<void>;
    playerJoined(gameId: string, gameState: TGameState, opts?: { lastUpdateAt?: number }): Promise<void>;
}

async function postNotify(
    options: CreateGameNotifierOptions,
    gameId: string,
    message: BaseMessage
): Promise<void> {
    if (options.workerUrl) {
        const payload = { gameId, message };
        const response = await fetch(`${options.workerUrl}/notify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(options.timeout ?? 3000)
        });
        if (!response.ok) {
            const text = await response.text();
            throw new Error(`Notify failed (${response.status}): ${text}`);
        }
        return;
    }
    await sendNotification({
        config: options.config,
        gameId,
        message,
        useLocal: options.useLocal,
        timeout: options.timeout
    });
}

export function createGameNotifier<TGameState = unknown, TAction = unknown>(
    options: CreateGameNotifierOptions
): GameNotifier<TGameState, TAction> {
    return {
        notify(gameId, message) {
            return postNotify(options, gameId, message);
        },

        gameUpdate(gameId, gameState, opts) {
            const message: GameUpdateMessage<TGameState> = {
                type: 'gameUpdate',
                gameId,
                gameState,
                lastUpdateAt: opts?.lastUpdateAt,
                seq: opts?.seq,
                timestamp: Date.now()
            };
            return postNotify(options, gameId, message);
        },

        gameSnapshot(gameId, gameState, seq, opts) {
            const message: GameSnapshotMessage<TGameState> = {
                type: 'gameSnapshot',
                gameId,
                gameState,
                seq,
                lastUpdateAt: opts?.lastUpdateAt,
                timestamp: Date.now()
            };
            return postNotify(options, gameId, message);
        },

        gameAction(gameId, seq, action, opts) {
            const message: GameActionMessage<TAction> = {
                type: 'gameAction',
                gameId,
                seq,
                action,
                lastUpdateAt: opts?.lastUpdateAt,
                timestamp: Date.now()
            };
            return postNotify(options, gameId, message);
        },

        gameStarted(gameId, gameState, opts) {
            const message: GameStartedMessage<TGameState> = {
                type: 'gameStarted',
                gameId,
                gameState,
                lastUpdateAt: opts?.lastUpdateAt,
                timestamp: Date.now()
            };
            return postNotify(options, gameId, message);
        },

        gameEnded(gameId, gameState, opts) {
            const message: GameEndedMessage<TGameState> = {
                type: 'gameEnded',
                gameId,
                gameState,
                lastUpdateAt: opts?.lastUpdateAt,
                timestamp: Date.now()
            };
            return postNotify(options, gameId, message);
        },

        playerJoined(gameId, gameState, opts) {
            const message: PlayerJoinedMessage<TGameState> = {
                type: 'playerJoined',
                gameId,
                gameState,
                lastUpdateAt: opts?.lastUpdateAt,
                timestamp: Date.now()
            };
            return postNotify(options, gameId, message);
        }
    };
}
