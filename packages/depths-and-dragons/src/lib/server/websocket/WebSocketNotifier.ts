import {
    getLobbyGameId,
    getWorkerHttpUrl,
    isLocalDevelopment,
    logger,
    type WebSocketConfig
} from 'multiplayer-framework/shared';
import type { LobbyGameSummary, LobbyUpdateMessage } from 'multiplayer-framework/shared';
import type { GameDifficulty, GameRecord } from '@dnd/game-core/types';
import { getScenarioById } from '@dnd/game-core/scenario/scenarios';
import { GAME_IDENTIFIER } from '$lib/gameBranding';
import { WEBSOCKET_CONFIG, SESSION_WORKER_CONFIG } from '$lib/websocket-config';
import { isConnectionError } from '../networkUtils';

const TIMEOUT = 3000;

export type NotifyEnv = {
    SESSION_WORKER_URL?: string;
    MULTIPLAYER_WORKER_URL?: string;
    SERVICE_AUTH_SECRET?: string;
};

/** Prefer wrangler/platform bindings; Cloudflare Workers have no window or NODE_ENV. */
export function resolveNotifyWorkerUrl(config: WebSocketConfig, platformUrl: string | undefined): string {
    const bound = platformUrl?.trim();
    if (bound) {
        return bound.replace(/\/$/, '');
    }
    const inBrowser = typeof window !== 'undefined';
    const inDevServer =
        !inBrowser && typeof process !== 'undefined' && process.env?.NODE_ENV === 'development';
    const useLocal = !!config.localHost && (isLocalDevelopment() || inDevServer);
    return getWorkerHttpUrl(config, useLocal);
}

function isLocalWorkerBinding(url: string | undefined): boolean {
    if (!url?.trim()) return false;
    try {
        const host = new URL(url).hostname;
        return host === 'localhost' || host === '127.0.0.1';
    } catch {
        return false;
    }
}

function getMultiplayerWorkerUrl(env?: NotifyEnv): string {
    if (env?.MULTIPLAYER_WORKER_URL?.trim()) {
        return env.MULTIPLAYER_WORKER_URL.replace(/\/$/, '');
    }
    if (isLocalWorkerBinding(env?.SESSION_WORKER_URL)) {
        return getWorkerHttpUrl(WEBSOCKET_CONFIG, true);
    }
    return resolveNotifyWorkerUrl(WEBSOCKET_CONFIG, undefined);
}

function getSessionWorkerUrl(env?: NotifyEnv): string {
    return resolveNotifyWorkerUrl(SESSION_WORKER_CONFIG, env?.SESSION_WORKER_URL);
}

function serviceAuthHeaders(env?: Record<string, unknown>): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const secret = env?.SERVICE_AUTH_SECRET as string | undefined;
    if (secret) {
        headers['X-Service-Auth'] = secret;
    }
    return headers;
}

async function postNotify(
    workerUrl: string,
    gameId: string,
    message: unknown,
    label: string,
    env?: Record<string, unknown>
): Promise<void> {
    try {
        const res = await fetch(`${workerUrl}/notify`, {
            method: 'POST',
            headers: serviceAuthHeaders(env),
            body: JSON.stringify({ gameId, message }),
            signal: AbortSignal.timeout(TIMEOUT)
        });
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            logger.warn(
                `WebSocket notify failed for ${gameId} (${label}, ${workerUrl}, ${res.status}): ${text}`
            );
        }
    } catch (error) {
        if (isConnectionError(error)) {
            logger.debug(`Notification skipped for ${gameId} (${label}) - worker not available`);
        } else {
            logger.error(`Failed to notify clients for ${gameId} (${label}):`, error);
        }
    }
}

export function wsNotifyEnv(platform?: { env?: NotifyEnv }): NotifyEnv | undefined {
    return platform?.env;
}

function gameRecordToLobbySummary(
    game: GameRecord
): LobbyGameSummary & { scenarioTitle?: string; difficulty?: GameDifficulty } {
    const scenario = getScenarioById(game.dnd.scenarioId);
    return {
        gameId: game.gameId,
        status: game.status,
        playerCount: game.players.filter((p) => p.name.trim()).length,
        maxPlayers: game.maxPlayers,
        createdAt: game.createdAt,
        players: game.players,
        scenarioTitle: scenario?.title,
        difficulty: game.dnd.difficulty
    };
}

async function notifyLobby(message: LobbyUpdateMessage, env?: NotifyEnv): Promise<void> {
    const lobbyGameId = getLobbyGameId(GAME_IDENTIFIER);
    await postNotify(getMultiplayerWorkerUrl(env), lobbyGameId, message, 'lobby', env);
}

export const WebSocketNotifications = {
    async lobbyGameCreated(game: GameRecord, env?: NotifyEnv): Promise<void> {
        await notifyLobby(
            {
                type: 'lobbyUpdate',
                event: 'gameCreated',
                timestamp: Date.now(),
                game: gameRecordToLobbySummary(game)
            },
            env
        );
    },

    async lobbyGameUpdated(game: GameRecord, env?: NotifyEnv): Promise<void> {
        await notifyLobby(
            {
                type: 'lobbyUpdate',
                event: 'gameUpdated',
                timestamp: Date.now(),
                gameId: game.gameId,
                game: gameRecordToLobbySummary(game)
            },
            env
        );
    },

    async lobbyGameRemoved(gameId: string, env?: NotifyEnv): Promise<void> {
        await notifyLobby(
            {
                type: 'lobbyUpdate',
                event: 'gameRemoved',
                timestamp: Date.now(),
                gameId
            },
            env
        );
    },

    async gameUpdate(game: GameRecord, env?: NotifyEnv): Promise<void> {
        const payload = { type: 'gameUpdate', gameState: game, timestamp: Date.now() };
        await Promise.all([
            postNotify(getSessionWorkerUrl(env), game.gameId, payload, 'session', env),
            postNotify(getMultiplayerWorkerUrl(env), game.gameId, payload, 'multiplayer', env)
        ]);
    },

    async gameStarted(game: GameRecord, env?: NotifyEnv): Promise<void> {
        const payload = { type: 'gameStarted', gameState: game, timestamp: Date.now() };
        await Promise.all([
            postNotify(getSessionWorkerUrl(env), game.gameId, payload, 'session', env),
            postNotify(getMultiplayerWorkerUrl(env), game.gameId, payload, 'multiplayer', env)
        ]);
    },

    async resumeSession(gameId: string, env?: NotifyEnv): Promise<void> {
        try {
            const workerUrl = getSessionWorkerUrl(env);
            await fetch(`${workerUrl}/resume?gameId=${encodeURIComponent(gameId)}`, {
                method: 'POST',
                headers: serviceAuthHeaders(env),
                body: JSON.stringify({ gameId }),
                signal: AbortSignal.timeout(TIMEOUT)
            });
        } catch (error) {
            if (isConnectionError(error)) {
                logger.debug(`Resume skipped for ${gameId} - session worker not available`);
            } else {
                logger.warn(`Failed to resume session for ${gameId}:`, error);
            }
        }
    }
};
