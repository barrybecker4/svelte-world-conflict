import { json } from '@sveltejs/kit';
import type { Player, AiDifficulty, WarfrontState } from '$lib/game/entities/gameTypes';
import { getPlayerColor, getPlayerDefaultName } from '$lib/game/constants/playerConfigs';
import { logger } from 'multiplayer-framework/shared';
import { GameStorage, VersionConflictError, type GameRecord } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { generateShortGameId } from 'shared-ui';
import { createInitialState } from '$lib/game/state/WarfrontStateFactory';

export function generateGameId(): string {
    return generateShortGameId('wf');
}

export function createPlayer(name: string, slotIndex: number, isAI: boolean, difficulty?: AiDifficulty): Player {
    return {
        slotIndex,
        name: name.trim() || getPlayerDefaultName(slotIndex),
        color: getPlayerColor(slotIndex),
        isAI,
        difficulty,
        eliminated: false,
        unitsBuilt: 0,
        unitsLost: 0,
        unitsKilled: 0,
        structuresBuilt: 0,
        structuresLost: 0,
        structuresKilled: 0
    };
}

/** Client-facing API error with an HTTP status (defaults to 400). */
export class ApiError extends Error {
    readonly status: number;

    constructor(message: string, status = 400) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

export interface HandleApiErrorOptions {
    status?: number;
}

export function handleApiError(
    error: unknown,
    context: string,
    statusOrOptions: number | HandleApiErrorOptions = 500
): Response {
    const options: HandleApiErrorOptions =
        typeof statusOrOptions === 'number' ? { status: statusOrOptions } : statusOrOptions;

    const message = error instanceof Error ? error.message : 'Unknown error';
    const status =
        options.status ?? (error instanceof ApiError ? error.status : 500);

    if (status >= 500) {
        logger.error(`Error ${context}: ${message}`);
    } else {
        logger.warn(`Error ${context}: ${message}`);
    }

    return json({ error: message, context }, { status });
}

export function buildPlayersForStart(gameRecord: GameRecord): Player[] {
    const players = [...gameRecord.players];
    const slots = gameRecord.pendingConfiguration?.playerSlots ?? [];

    for (const slot of slots) {
        if (slot.type !== 'AI' && slot.type !== 'Open') continue;
        if (players.some(player => player.slotIndex === slot.slotIndex)) continue;

        const difficulty: AiDifficulty = slot.type === 'Open' ? 'medium' : slot.difficulty || 'easy';
        players.push(createPlayer(slot.name || getPlayerDefaultName(slot.slotIndex), slot.slotIndex, true, difficulty));
    }

    return players.sort((a, b) => a.slotIndex - b.slotIndex);
}

export async function startGame(
    gameId: string,
    gameStorage: GameStorage
): Promise<{ success: boolean; gameState?: WarfrontState }> {
    try {
        const gameRecord = await gameStorage.loadPendingGame(gameId);

        if (!gameRecord || gameRecord.status !== 'PENDING' || !gameRecord.pendingConfiguration) {
            return { success: false };
        }

        const expectedLastUpdateAt = gameRecord.lastUpdateAt;
        const { settings } = gameRecord.pendingConfiguration;
        const players = buildPlayersForStart(gameRecord);
        const gameState = createInitialState(gameId, players, settings);

        gameRecord.status = 'ACTIVE';
        gameRecord.gameState = gameState;
        gameRecord.players = gameState.players;
        delete gameRecord.pendingConfiguration;

        await gameStorage.saveGame(gameRecord, expectedLastUpdateAt);
        await WebSocketNotifications.gameStarted(gameId, gameRecord.gameState);
        await WebSocketNotifications.lobbyGameRemoved(gameId);

        logger.info(`Game ${gameId} started with ${gameRecord.players.length} players`);

        return { success: true, gameState: gameRecord.gameState };
    } catch (error) {
        if (error instanceof VersionConflictError) {
            logger.warn(`Start game ${gameId} version conflict`);
            return { success: false };
        }
        logger.error(`Failed to start game ${gameId}:`, error);
        return { success: false };
    }
}

/** Host = lowest non-AI player slot on the pending (or active) player list. */
export function getHostSlotIndex(players: { slotIndex: number; isAI?: boolean }[]): number | null {
    const humans = players.filter(p => !p.isAI).sort((a, b) => a.slotIndex - b.slotIndex);
    return humans[0]?.slotIndex ?? null;
}
