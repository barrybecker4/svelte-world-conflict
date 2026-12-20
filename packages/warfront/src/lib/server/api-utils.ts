import { json } from '@sveltejs/kit';
import type { Player, AiDifficulty, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { getPlayerColor, getPlayerDefaultName } from '#lib/game/constants/playerConfigs.js';
import { logger, isPendingVersionConflict } from 'multiplayer-framework/shared';
import { GameStorage, type GameRecord } from '#lib/server/storage/GameStorage.js';
import { generateShortGameId } from 'shared-ui';
import { createInitialState } from '#lib/game/state/WarfrontStateFactory.js';
import { resolveSlotTeamId } from '#lib/game/teams/teams.js';
import { resolvePlayMode } from '#lib/game/playMode.js';
import { DEFAULT_AI_DIFFICULTY } from '#lib/game/constants/gameConstants.js';

export function generateGameId(): string {
    return generateShortGameId('wf');
}

export function createPlayer(
    name: string,
    slotIndex: number,
    isAI: boolean,
    difficulty?: AiDifficulty,
    teamId: number = slotIndex,
    spawnIndex?: number
): Player {
    return {
        slotIndex,
        teamId,
        name: name.trim() || getPlayerDefaultName(slotIndex),
        color: getPlayerColor(slotIndex),
        isAI,
        difficulty,
        spawnIndex,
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
    const matchMode = gameRecord.pendingConfiguration?.settings?.matchMode;

    for (const slot of slots) {
        if (slot.type !== 'AI' && slot.type !== 'Open') continue;
        if (players.some(player => player.slotIndex === slot.slotIndex)) continue;

        const difficulty: AiDifficulty = slot.type === 'Open' ? DEFAULT_AI_DIFFICULTY : slot.difficulty || DEFAULT_AI_DIFFICULTY;
        players.push(
            createPlayer(
                slot.name || getPlayerDefaultName(slot.slotIndex),
                slot.slotIndex,
                true,
                difficulty,
                resolveSlotTeamId(slot, matchMode),
                slot.spawnIndex
            )
        );
    }

    // Ensure humans already in the lobby pick up slot team / spawn assignments.
    for (const player of players) {
        const slot = slots.find(s => s.slotIndex === player.slotIndex);
        if (slot) {
            player.teamId = resolveSlotTeamId(slot, matchMode);
            if (typeof slot.spawnIndex === 'number') {
                player.spawnIndex = slot.spawnIndex;
            }
        } else if (typeof player.teamId !== 'number') {
            player.teamId = player.slotIndex;
        }
    }

    return players.sort((a, b) => a.slotIndex - b.slotIndex);
}

export async function startGame(
    game: string | GameRecord,
    gameStorage: GameStorage
): Promise<{ success: boolean; gameState?: WarfrontState; game?: GameRecord }> {
    const gameId = typeof game === 'string' ? game : game.gameId;
    try {
        const gameRecord = typeof game === 'string' ? await gameStorage.loadPendingGame(gameId) : game;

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
        gameRecord.playMode = resolvePlayMode(gameState.players);
        delete gameRecord.pendingConfiguration;
        delete gameRecord.rematchArrivedSlots;

        await gameStorage.saveGame(gameRecord, expectedLastUpdateAt);

        logger.info(`Game ${gameId} started with ${gameRecord.players.length} players`);

        return { success: true, gameState: gameRecord.gameState, game: gameRecord };
    } catch (error) {
        if (isPendingVersionConflict(error)) {
            logger.warn(`Start game ${gameId} version conflict`);
            return { success: false };
        }
        logger.error(`Failed to start game ${gameId}:`, error);
        return { success: false };
    }
}

export { getHostSlotIndex } from 'multiplayer-framework/shared';
