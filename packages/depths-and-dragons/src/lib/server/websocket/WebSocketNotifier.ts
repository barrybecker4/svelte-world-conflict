/**
 * Not migrated to createRedactedGameWebSocketNotifier: wire is dual-channel
 * (session worker + multiplayer worker, ADR 0011 waiting-room contract via
 * joinGame.ts notify paths) and methods take NotifyEnv for service-auth /
 * env-specific worker URLs — incompatible with the single-worker factory.
 */
import { createLobbyNotifier, getLobbyChannelId } from 'multiplayer-framework/shared';
import type { LobbyGameSummary } from 'multiplayer-framework/shared';
import type { GameDifficulty } from '@dnd/game-core/types';
import type { GameRecord } from '#lib/roomTypes.js';
import { getScenarioById } from '@dnd/game-core/scenario/scenarios';
import { GAME_IDENTIFIER } from '#lib/config/gameBranding.js';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { getMultiplayerWorkerUrl, getSessionWorkerUrl } from './notifyUrls';
import type { NotifyEnv } from './notifyTypes';
import { notifyGameEvent, postNotify, postResume } from './notifyTransport';
import { lobbySnapshot } from '../game/pendingRoster';

export type { NotifyEnv };
export { resolveNotifyWorkerUrl } from './notifyUrls';

export function wsNotifyEnv(platform?: { env?: NotifyEnv }): NotifyEnv | undefined {
    return platform?.env;
}

function gameRecordToLobbySummary(
    game: GameRecord
): LobbyGameSummary & { scenarioTitle?: string; difficulty?: GameDifficulty; hostSlotIndex: number } {
    const scenario = getScenarioById(game.dnd.scenarioId);
    return {
        gameId: game.gameId,
        hostSlotIndex: game.hostSlotIndex,
        roomCode: game.status === 'PENDING' ? game.roomCode : undefined,
        status: game.status,
        playerCount: game.players.filter(p => p.name.trim()).length,
        maxPlayers: game.maxPlayers,
        createdAt: game.createdAt,
        players: game.players,
        scenarioTitle: scenario?.title,
        difficulty: game.dnd.difficulty
    };
}

function createDndLobbyNotifier(env?: NotifyEnv) {
    return createLobbyNotifier({
        gameIdentifier: GAME_IDENTIFIER,
        config: WEBSOCKET_CONFIG,
        toSummary: game => gameRecordToLobbySummary(game as GameRecord),
        sendLobbyMessage: async message => {
            const lobbyChannelId = getLobbyChannelId(GAME_IDENTIFIER);
            await postNotify(getMultiplayerWorkerUrl(env), lobbyChannelId, message, 'lobby', env);
        }
    });
}

export const WebSocketNotifications = {
    async lobbyGameCreated(game: GameRecord, env?: NotifyEnv): Promise<void> {
        await createDndLobbyNotifier(env).lobbyGameCreated(game);
    },

    async lobbyGameUpdated(game: GameRecord, env?: NotifyEnv): Promise<void> {
        await createDndLobbyNotifier(env).lobbyGameUpdated(game);
    },

    async lobbyGameRemoved(gameId: string, env?: NotifyEnv): Promise<void> {
        await createDndLobbyNotifier(env).lobbyGameRemoved(gameId);
    },

    async gameUpdate(game: GameRecord, env?: NotifyEnv): Promise<void> {
        await notifyGameEvent('gameUpdate', game, game, env, getSessionWorkerUrl(env), getMultiplayerWorkerUrl(env), lobbySnapshot(game));
    },

    async gameStarted(game: GameRecord, env?: NotifyEnv): Promise<void> {
        await notifyGameEvent('gameStarted', game, game, env, getSessionWorkerUrl(env), getMultiplayerWorkerUrl(env));
    },

    async resumeSession(gameId: string, env?: NotifyEnv): Promise<void> {
        await postResume(gameId, getSessionWorkerUrl(env), env);
    }
};
