import { json } from '@sveltejs/kit';
import { DEFAULT_AI_DIFFICULTY, type Player, type AiDifficulty } from '#lib/game/entities/gameTypes.js';
import { getPlayerColor, getPlayerDefaultName } from '#lib/game/constants/playerConfigs.js';
import { logger, isPendingVersionConflict } from 'multiplayer-framework/shared';
import { GameStorage, type GameRecord } from '#lib/server/storage/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { generateShortGameId } from 'shared-ui';
import { createInitialState } from '#lib/game/state/WebHockeyStateFactory.js';
import { resolvePlayMode } from '#lib/game/playMode.js';

export function generateGameId(): string {
    return generateShortGameId('wh');
}

export function createPlayer(name: string, slotIndex: number, isAI: boolean, difficulty?: AiDifficulty): Player {
    return {
        slotIndex,
        name: name.trim() || getPlayerDefaultName(slotIndex),
        color: getPlayerColor(slotIndex),
        isAI,
        difficulty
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
            const isVersionConflict = isPendingVersionConflict(error);
            if (isVersionConflict && attempt < maxAttempts) {
                await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
                continue;
            }
            throw error;
        }
    }

    throw new Error(`${operationName} failed unexpectedly`);
}

export function buildPlayersForStart(gameRecord: GameRecord): Player[] {
    const players = [...gameRecord.players];
    const slots = gameRecord.pendingConfiguration?.playerSlots ?? [];

    for (const slot of slots) {
        if (slot.type !== 'AI' && slot.type !== 'Open') continue;
        if (players.some(player => player.slotIndex === slot.slotIndex)) continue;

        // Start Anyway: unfilled Open seats become default-difficulty AI.
        const difficulty: AiDifficulty =
            slot.type === 'Open' ? DEFAULT_AI_DIFFICULTY : slot.difficulty || DEFAULT_AI_DIFFICULTY;
        players.push(createPlayer(slot.name || getPlayerDefaultName(slot.slotIndex), slot.slotIndex, true, difficulty));
    }

    return players.sort((a, b) => a.slotIndex - b.slotIndex);
}

export async function startGame(
    game: string | GameRecord,
    gameStorage: GameStorage
): Promise<{
    success: boolean;
    gameState?: import('#lib/game/entities/gameTypes.js').WebHockeyState;
    game?: GameRecord;
}> {
    const gameId = typeof game === 'string' ? game : game.gameId;
    try {
        const gameRecord = typeof game === 'string' ? await gameStorage.loadPendingGame(gameId) : game;

        if (!gameRecord || gameRecord.status !== 'PENDING' || !gameRecord.pendingConfiguration) {
            return { success: false };
        }

        const { settings } = gameRecord.pendingConfiguration;
        const players = buildPlayersForStart(gameRecord);
        const gameState = createInitialState(gameId, players, {
            tableSize: settings.tableSize ?? players.length,
            scoreTo: settings.scoreTo,
            puckFriction: settings.puckFriction
        });

        gameRecord.status = 'ACTIVE';
        gameRecord.gameState = gameState;
        gameRecord.players = gameState.players;
        gameRecord.playMode = resolvePlayMode(gameState.players);
        delete gameRecord.pendingConfiguration;
        delete gameRecord.rematchArrivedSlots;

        await gameStorage.saveGame(gameRecord, gameRecord.lastUpdateAt);

        logger.info(`Game ${gameId} started with ${gameRecord.players.length} players`);

        return { success: true, gameState: gameRecord.gameState, game: gameRecord };
    } catch (error) {
        logger.error(`Failed to start game ${gameId}:`, error);
        return { success: false };
    }
}
