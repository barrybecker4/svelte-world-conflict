import { json } from '@sveltejs/kit';
import type { Player, AiDifficulty } from '$lib/game/entities/gameTypes';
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

export function handleApiError(error: unknown, context: string): Response {
    const message = error instanceof Error ? error.message : 'Unknown error';
    logger.error(`Error ${context}: ${message}`);
    return json({ error: message, context }, { status: 500 });
}

export async function saveAndNotify(
    gameId: string,
    gameRecord: GameRecord,
    gameStorage: GameStorage,
    expectedLastUpdateAt: number
): Promise<void> {
    await gameStorage.saveGame(gameRecord, expectedLastUpdateAt);
    if (gameRecord.gameState) {
        await WebSocketNotifications.gameUpdate(gameId, gameRecord.gameState);
    }
}

export async function withRetry<T>(
    operation: () => Promise<T>,
    options: { maxAttempts?: number; operationName?: string } = {}
): Promise<T> {
    const { maxAttempts = 4, operationName = 'operation' } = options;
    const RETRY_DELAY_MS = 100;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await operation();
        } catch (error) {
            const isVersionConflict = error instanceof VersionConflictError;
            if (isVersionConflict && attempt < maxAttempts) {
                await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
                continue;
            }
            throw error;
        }
    }

    throw new Error(`${operationName} failed unexpectedly`);
}

function buildPlayersForStart(gameRecord: GameRecord): Player[] {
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
): Promise<{ success: boolean; gameState?: import('$lib/game/entities/gameTypes').WarfrontState }> {
    try {
        const gameRecord = await gameStorage.loadPendingGame(gameId);

        if (!gameRecord || gameRecord.status !== 'PENDING' || !gameRecord.pendingConfiguration) {
            return { success: false };
        }

        const { settings } = gameRecord.pendingConfiguration;
        const players = buildPlayersForStart(gameRecord);
        const gameState = createInitialState(gameId, players, settings);

        gameRecord.status = 'ACTIVE';
        gameRecord.gameState = gameState;
        gameRecord.players = gameState.players;
        delete gameRecord.pendingConfiguration;

        await gameStorage.saveGame(gameRecord);
        await WebSocketNotifications.gameStarted(gameId, gameRecord.gameState);
        await WebSocketNotifications.lobbyGameRemoved(gameId);

        logger.info(`Game ${gameId} started with ${gameRecord.players.length} players`);

        return { success: true, gameState: gameRecord.gameState };
    } catch (error) {
        logger.error(`Failed to start game ${gameId}:`, error);
        return { success: false };
    }
}
