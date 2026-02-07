import { GameStorage, type GameRecord } from '$lib/server/storage/GameStorage';
import { GameState, type Player } from '$lib/game/state/GameState';
import {
    EndTurnCommand,
    CommandProcessor,
    ArmyMoveCommand,
    BuildCommand,
    type Command
} from '$lib/game/commands';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { GAME_CONSTANTS } from '$lib/game/constants/gameConstants';
import { TEMPLE_UPGRADES_BY_NAME } from '$lib/game/constants/templeUpgradeDefinitions';
import { logger } from 'multiplayer-framework/shared';
import type { MoveMetadata } from '$lib/server/storage/types';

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

export function validateRequest(
    gameId: string | undefined,
    playerId: string | undefined
): { error?: string } {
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

export function validatePlayerTurn(
    game: GameRecord,
    gameState: GameState,
    playerSlotIndex: number
): ValidationResult {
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

function createMoveCommand(
    move: PendingMove,
    moveIndex: number,
    gameState: GameState,
    player: Player
): { command?: Command; metadata?: MoveMetadata; error?: string } {
    if (move.type === 'ARMY_MOVE') {
        if (move.source === undefined || move.destination === undefined || move.count === undefined) {
            logger.error('Invalid ARMY_MOVE - missing parameters:', move);
            return { error: `Invalid move ${moveIndex + 1}: missing parameters` };
        }
        return {
            command: new ArmyMoveCommand(gameState, player, move.source, move.destination, move.count),
            metadata: {
                type: 'army_move',
                sourceRegion: move.source,
                targetRegion: move.destination,
                soldierCount: move.count
            }
        };
    }
    if (move.type === 'BUILD') {
        if (move.regionIndex === undefined || move.upgradeIndex === undefined) {
            logger.error('Invalid BUILD - missing parameters:', move);
            return { error: `Invalid move ${moveIndex + 1}: missing parameters` };
        }
        const isRecruit = move.upgradeIndex === TEMPLE_UPGRADES_BY_NAME.SOLDIER.index;
        return {
            command: new BuildCommand(gameState, player, move.regionIndex, move.upgradeIndex),
            metadata: {
                type: isRecruit ? 'recruit' : 'upgrade',
                targetRegion: move.regionIndex
            }
        };
    }
    logger.error('Unknown move type:', move.type);
    return { error: `Invalid move ${moveIndex + 1}: unknown type` };
}

export function processPendingMoves(
    moves: PendingMove[],
    initialGameState: GameState,
    player: Player,
    commandProcessor: CommandProcessor
): {
    result?: { gameState: GameState; lastAttackSequence: unknown[] | undefined; turnMoves: MoveMetadata[] };
    error?: { message: string; status: number };
} {
    let gameState = initialGameState;
    let lastAttackSequence: unknown[] | undefined;
    const turnMoves: MoveMetadata[] = [];

    for (let i = 0; i < moves.length; i++) {
        const move = moves[i];
        const { command, metadata, error } = createMoveCommand(move, i, gameState, player);
        if (error || !command) {
            return { error: { message: error!, status: 400 } };
        }
        const moveResult = commandProcessor.process(command);
        if (!moveResult.success) {
            logger.error(`Move ${i + 1} failed:`, moveResult.error);
            return { error: { message: `Move ${i + 1} failed: ${moveResult.error}`, status: 400 } };
        }
        gameState = moveResult.newState!;
        if (moveResult.attackSequence) {
            lastAttackSequence = moveResult.attackSequence;
            if (metadata) metadata.attackSequence = moveResult.attackSequence;
        }
        if (metadata) turnMoves.push(metadata);
    }
    return { result: { gameState, lastAttackSequence, turnMoves } };
}

export function executeEndTurnCommand(
    gameState: GameState,
    player: Player,
    commandProcessor: CommandProcessor
): { stateAfterHuman?: GameState; error?: { message: string; status: number } } {
    const endTurnCommand = new EndTurnCommand(gameState, player);
    const result = commandProcessor.process(endTurnCommand);
    if (!result.success) {
        return { error: { message: result.error || 'Failed to end turn', status: 400 } };
    }
    return { stateAfterHuman: result.newState! };
}

function buildUpdatedGame(
    game: GameRecord,
    finalGameState: GameState,
    lastAttackSequence: unknown[] | undefined,
    turnMoves: MoveMetadata[]
): GameRecord {
    const endResult = finalGameState.endResult;
    const gameStatus: 'ACTIVE' | 'COMPLETED' = endResult ? 'COMPLETED' : 'ACTIVE';
    return {
        ...game,
        status: gameStatus,
        worldConflictState: finalGameState.toJSON(),
        currentPlayerSlot: finalGameState.currentPlayerSlot,
        lastMoveAt: Date.now(),
        lastAttackSequence,
        turnMoves: turnMoves.length > 0 ? turnMoves : undefined
    };
}

async function broadcastAndSave(updatedGame: GameRecord, gameStorage: GameStorage): Promise<void> {
    await WebSocketNotifications.gameUpdate(updatedGame);
    const gameForStorage = {
        ...updatedGame,
        lastAttackSequence: undefined,
        turnMoves: undefined
    };
    await gameStorage.saveGame(gameForStorage);
}

export async function runPostHumanTurn(
    game: GameRecord,
    finalGameState: GameState,
    lastAttackSequence: unknown[] | undefined,
    turnMoves: MoveMetadata[],
    gameStorage: GameStorage,
    gameId: string,
    platform: App.Platform
): Promise<{
    finalGameState: GameState;
    updatedGame: GameRecord;
    /** All AI moves (with attack sequences) for client battle replay */
    replayData?: { turnMoves: MoveMetadata[] };
}> {
    const nextPlayer = finalGameState.getCurrentPlayer();
    const isNextPlayerAi = nextPlayer?.isAI;

    if (isNextPlayerAi && turnMoves.length > 0) {
        const afterHumanGame = buildUpdatedGame(game, finalGameState, lastAttackSequence, turnMoves);
        await WebSocketNotifications.gameUpdate(afterHumanGame);
    }

    let stateAfterAi = finalGameState;
    let replayData: { turnMoves: MoveMetadata[] } | undefined;
    if (isNextPlayerAi) {
        const { processAiTurns } = await import('$lib/server/ai/AiTurnProcessor');
        const result = await processAiTurns(finalGameState, gameStorage, gameId, platform);
        stateAfterAi = result.finalState;
        if (result.allMoves.length > 0) {
            replayData = { turnMoves: result.allMoves };
        }
    }

    const finalTurnMoves = isNextPlayerAi ? [] : turnMoves;
    const updatedGame = buildUpdatedGame(game, stateAfterAi, lastAttackSequence, finalTurnMoves);
    await broadcastAndSave(updatedGame, gameStorage);
    return { finalGameState: stateAfterAi, updatedGame, replayData };
}
