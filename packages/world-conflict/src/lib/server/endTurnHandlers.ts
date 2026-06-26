import { GameStorage, type GameRecord } from '$lib/server/storage/GameStorage';
import { GameState, type Player } from '$lib/game/state/GameState';
import { GAME_CONSTANTS } from '$lib/game/constants/gameConstants';
import { logger } from 'multiplayer-framework/shared';
import type { MoveMetadata } from '$lib/server/storage/types';
import { reduceWorldConflict } from '$lib/game/actions/reduce';
import type { WorldConflictAction } from '$lib/game/actions/types';
import {
    broadcastGameAction,
    broadcastGameSnapshot
} from '$lib/server/websocket/gameBroadcast';

export interface PendingMove {
    type: 'ARMY_MOVE' | 'BUILD';
    source?: number;
    destination?: number;
    count?: number;
    regionIndex?: number;
    upgradeIndex?: number;
}

export interface EndTurnRequest {
    playerId: string;
    moves?: PendingMove[];
}

export interface ValidationResult {
    error?: { message: string; status: number };
    game?: GameRecord;
    player?: Player;
    playerSlotIndex?: number;
}

export function validateRequest(gameId: string | undefined, playerId: string | undefined): { error?: string } {
    if (!gameId) return { error: 'Game ID is required' };
    if (!playerId) return { error: 'Player ID is required' };
    return {};
}

export function parsePlayerId(playerId: string): {
    playerSlotIndex?: number;
    error?: string;
} {
    const playerSlotIndex = parseInt(playerId);
    if (isNaN(playerSlotIndex) || playerSlotIndex < 0 || playerSlotIndex >= GAME_CONSTANTS.MAX_PLAYERS) {
        return { error: `Invalid player ID: ${playerId}` };
    }
    return { playerSlotIndex };
}

export function validatePlayerTurn(game: GameRecord, gameState: GameState, playerSlotIndex: number): ValidationResult {
    const currentTurnPlayer = gameState.players.find(p => p.slotIndex === gameState.currentPlayerSlot);
    if (!currentTurnPlayer || currentTurnPlayer.slotIndex !== playerSlotIndex) {
        return { error: { message: 'Not your turn', status: 400 } };
    }
    const player = game.players.find(p => p.slotIndex === playerSlotIndex);
    if (!player) {
        return { error: { message: 'Player not found in game', status: 400 } };
    }
    return { game, player, playerSlotIndex };
}

function pendingMoveToAction(
    move: PendingMove,
    slotIndex: number
): { action?: WorldConflictAction; error?: string } {
    if (move.type === 'ARMY_MOVE') {
        if (move.source === undefined || move.destination === undefined || move.count === undefined) {
            logger.error('Invalid ARMY_MOVE - missing parameters:', move);
            return { error: 'missing parameters' };
        }
        return {
            action: {
                type: 'armyMove',
                slotIndex,
                source: move.source,
                destination: move.destination,
                count: move.count
            }
        };
    }
    if (move.type === 'BUILD') {
        if (move.regionIndex === undefined || move.upgradeIndex === undefined) {
            logger.error('Invalid BUILD - missing parameters:', move);
            return { error: 'missing parameters' };
        }
        return {
            action: {
                type: 'build',
                slotIndex,
                regionIndex: move.regionIndex,
                upgradeIndex: move.upgradeIndex
            }
        };
    }
    logger.error('Unknown move type:', move.type);
    return { error: 'unknown type' };
}

export async function processPendingMoves(
    gameId: string,
    moves: PendingMove[],
    initialGameState: GameState,
    playerSlotIndex: number
): Promise<{
    result?: { gameState: GameState };
    error?: { message: string; status: number };
}> {
    const stateData = initialGameState.toJSON();

    for (let i = 0; i < moves.length; i++) {
        const move = moves[i];
        const { action, error } = pendingMoveToAction(move, playerSlotIndex);
        if (error || !action) {
            return { error: { message: `Invalid move ${i + 1}: ${error}`, status: 400 } };
        }

        try {
            const presentation = reduceWorldConflict(stateData, action);
            await broadcastGameAction(gameId, stateData, action, presentation);
        } catch (err) {
            const message = err instanceof Error ? err.message : 'Action failed';
            logger.error(`Move ${i + 1} failed:`, message);
            return { error: { message: `Move ${i + 1} failed: ${message}`, status: 400 } };
        }
    }

    return { result: { gameState: GameState.fromJSON(stateData) } };
}

export async function executeEndTurnCommand(
    gameId: string,
    gameState: GameState,
    playerSlotIndex: number
): Promise<{ stateAfterHuman?: GameState; error?: { message: string; status: number } }> {
    const stateData = gameState.toJSON();
    const action: WorldConflictAction = { type: 'endTurn', slotIndex: playerSlotIndex };

    try {
        reduceWorldConflict(stateData, action);
        await broadcastGameAction(gameId, stateData, action);
        return { stateAfterHuman: GameState.fromJSON(stateData) };
    } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to end turn';
        return { error: { message, status: 400 } };
    }
}

function buildUpdatedGame(game: GameRecord, finalGameState: GameState): GameRecord {
    const endResult = finalGameState.endResult;
    const gameStatus: 'ACTIVE' | 'COMPLETED' = endResult ? 'COMPLETED' : 'ACTIVE';
    return {
        ...game,
        status: gameStatus,
        worldConflictState: finalGameState.toJSON(),
        currentPlayerSlot: finalGameState.currentPlayerSlot,
        lastMoveAt: Date.now()
    };
}

async function broadcastAndSave(
    gameId: string,
    updatedGame: GameRecord,
    gameStorage: GameStorage
): Promise<void> {
    await broadcastGameSnapshot(gameId, updatedGame.worldConflictState);
    await gameStorage.saveGame(updatedGame);
}

export async function runPostHumanTurn(
    game: GameRecord,
    finalGameState: GameState,
    gameStorage: GameStorage,
    gameId: string,
    platform: App.Platform
): Promise<{
    finalGameState: GameState;
    updatedGame: GameRecord;
    aiReplayMoves?: MoveMetadata[];
}> {
    const nextPlayer = finalGameState.getCurrentPlayer();
    const isNextPlayerAi = nextPlayer?.isAI;

    let stateAfterAi = finalGameState;
    let aiReplayMoves: MoveMetadata[] | undefined;
    if (isNextPlayerAi) {
        game.aiProcessingStartedAt = Date.now();
        await gameStorage.saveGame({ ...game, aiProcessingStartedAt: game.aiProcessingStartedAt });
        try {
            const { processAiTurns } = await import('$lib/server/ai/AiTurnProcessor');
            const result = await processAiTurns(finalGameState, gameStorage, gameId, platform);
            stateAfterAi = result.finalState;
            if (result.allMoves.length > 0) {
                aiReplayMoves = result.allMoves;
            }
        } finally {
            const latest = await gameStorage.getGame(gameId);
            if (latest) {
                latest.aiProcessingStartedAt = undefined;
                await gameStorage.saveGame(latest);
            }
        }
    }

    const updatedGame = buildUpdatedGame(game, stateAfterAi);
    await broadcastAndSave(gameId, updatedGame, gameStorage);
    return { finalGameState: stateAfterAi, updatedGame, aiReplayMoves };
}
