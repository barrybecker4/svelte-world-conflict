/**
 * AI Turn Processing Utility
 * Handles AI turn processing logic for World Conflict
 */
import type { Player } from '$lib/game/state/GameState';
import { GameState } from '$lib/game/state/GameState';
import type { GameStorage } from '$lib/server/storage/GameStorage';
import type { Command } from '$lib/game/commands/Command';
import { EndTurnCommand } from '$lib/game/commands';
import { GAME_CONSTANTS } from '$lib/game/constants/gameConstants';
import { pickAiMove } from './AiDecisionMaker';
import { ArmyMoveCommand } from '$lib/game/commands/ArmyMoveCommand';
import { BuildCommand } from '$lib/game/commands/BuildCommand';
import { TEMPLE_UPGRADES_BY_NAME } from '$lib/game/constants/templeUpgradeDefinitions';
import { checkGameEnd } from '$lib/game/mechanics/endGameLogic';
import type { AttackEvent } from '$lib/game/mechanics/AttackSequenceGenerator';
import { logger } from 'multiplayer-framework/shared';
import { reduceWorldConflict } from '$lib/game/actions/reduce';
import type { WorldConflictAction } from '$lib/game/actions/types';
import { broadcastGameAction, broadcastGameSnapshot } from '$lib/server/websocket/gameBroadcast';

/** Metadata about a move for client animation (attackSequence optional for battles) */
interface MoveMetadata {
    type: 'army_move' | 'recruit' | 'upgrade' | 'end_turn';
    sourceRegion?: number;
    targetRegion?: number;
    soldierCount?: number;
    attackSequence?: unknown[];
}

function commandToAction(command: Command, slotIndex: number): WorldConflictAction | null {
    if (command instanceof ArmyMoveCommand) {
        return {
            type: 'armyMove',
            slotIndex,
            source: command.source,
            destination: command.destination,
            count: command.count
        };
    }
    if (command instanceof BuildCommand) {
        return {
            type: 'build',
            slotIndex,
            regionIndex: command.regionIndex,
            upgradeIndex: command.upgradeIndex
        };
    }
    if (command instanceof EndTurnCommand) {
        return { type: 'endTurn', slotIndex };
    }
    return null;
}

function extractMoveMetadata(command: Command): MoveMetadata | undefined {
    if (command instanceof ArmyMoveCommand) {
        return {
            type: 'army_move',
            sourceRegion: command.source,
            targetRegion: command.destination,
            soldierCount: command.count
        };
    }
    if (command instanceof BuildCommand) {
        if (command.upgradeIndex === TEMPLE_UPGRADES_BY_NAME.SOLDIER.index) {
            return { type: 'recruit', targetRegion: command.regionIndex };
        }
        return { type: 'upgrade', targetRegion: command.regionIndex };
    }
    if (command instanceof EndTurnCommand) {
        return { type: 'end_turn' };
    }
    return undefined;
}

async function executeAiMove(currentState: GameState, currentPlayer: Player): Promise<{
    success: boolean;
    newState: GameState;
    attackSequence?: unknown[];
    moveMetadata?: MoveMetadata;
    action?: WorldConflictAction;
}> {
    const aiMove = await pickAiMove(currentPlayer, currentState);
    if (!aiMove) {
        return { success: false, newState: currentState };
    }

    const action = commandToAction(aiMove, currentPlayer.slotIndex);
    if (!action) {
        return { success: false, newState: currentState };
    }

    const stateData = currentState.toJSON();
    try {
        const presentation = reduceWorldConflict(stateData, action);
        return {
            success: true,
            newState: GameState.fromJSON(stateData),
            attackSequence: presentation.attackSequence,
            moveMetadata: extractMoveMetadata(aiMove),
            action
        };
    } catch (err) {
        logger.debug(`AI move failed: ${err instanceof Error ? err.message : err}`);
        return { success: false, newState: currentState };
    }
}

function endPlayerTurn(currentState: GameState, currentPlayer: Player): {
    success: boolean;
    newState: GameState;
    moveMetadata?: MoveMetadata;
    action?: WorldConflictAction;
} {
    const action: WorldConflictAction = { type: 'endTurn', slotIndex: currentPlayer.slotIndex };
    const stateData = currentState.toJSON();
    try {
        reduceWorldConflict(stateData, action);
        return {
            success: true,
            newState: GameState.fromJSON(stateData),
            moveMetadata: { type: 'end_turn' },
            action
        };
    } catch (err) {
        logger.error('Failed to end AI turn:', err instanceof Error ? err.message : err);
        return { success: false, newState: currentState };
    }
}

async function notifyGameAction(
    gameId: string,
    state: GameState,
    action: WorldConflictAction,
    attackSequence?: unknown[]
): Promise<void> {
    const stateData = state.toJSON();
    await broadcastGameAction(gameId, stateData, action, {
        attackSequence: attackSequence as AttackEvent[] | undefined
    });
}

async function saveFinalGameState(
    gameStorage: GameStorage,
    gameId: string,
    currentState: GameState
): Promise<void> {
    const finalGame = await gameStorage.getGame(gameId);
    if (!finalGame) return;

    finalGame.worldConflictState = currentState.toJSON();
    finalGame.currentPlayerSlot = currentState.currentPlayerSlot;
    finalGame.lastMoveAt = Date.now();

    if (currentState.endResult) {
        finalGame.status = 'COMPLETED';
        logger.info(
            `saveFinalGameState: Game ${gameId} ended during AI turns. endResult=${JSON.stringify(currentState.endResult)}, setting status=COMPLETED`
        );
    } else {
        logger.debug(`saveFinalGameState: Game ${gameId} continues. No endResult, status=${finalGame.status}`);
    }

    await gameStorage.saveGame(finalGame);
    logger.debug(`AI turns complete - saved to KV with status=${finalGame.status}`);

    await broadcastGameSnapshot(gameId, currentState.toJSON());
}

export interface AiTurnsResult {
    finalState: GameState;
    allMoves: MoveMetadata[];
}

interface AiProcessingContext {
    gameStorage: GameStorage;
    gameId: string;
    currentState: GameState;
    allMoves: MoveMetadata[];
}

function checkAndSetGameEnd(state: GameState): boolean {
    const gameEndCheck = checkGameEnd(state.toJSON(), state.players);
    if (gameEndCheck.isGameEnded && !state.endResult) {
        logger.info(
            `Game ended during AI move: ${gameEndCheck.reason}, winner: ${JSON.stringify(gameEndCheck.winner)}`
        );
        state.endResult = gameEndCheck.winner;
        return true;
    }
    return false;
}

async function handleSuccessfulMove(
    ctx: AiProcessingContext,
    moveResult: Awaited<ReturnType<typeof executeAiMove>>
): Promise<{ continueProcessing: boolean; updatedContext: AiProcessingContext }> {
    const allMoves = [...ctx.allMoves];
    if (moveResult.moveMetadata && moveResult.moveMetadata.type !== 'end_turn') {
        const moveWithSequence = { ...moveResult.moveMetadata };
        if (moveResult.attackSequence) {
            moveWithSequence.attackSequence = moveResult.attackSequence;
        }
        allMoves.push(moveWithSequence);
    }

    const updatedContext = {
        ...ctx,
        currentState: moveResult.newState,
        allMoves
    };

    if (moveResult.action) {
        await notifyGameAction(
            ctx.gameId,
            moveResult.newState,
            moveResult.action,
            moveResult.attackSequence
        );
    }

    if (checkAndSetGameEnd(updatedContext.currentState)) {
        return { continueProcessing: false, updatedContext };
    }

    await new Promise(resolve => setTimeout(resolve, GAME_CONSTANTS.AI_ACTION_DELAY_MS));
    return { continueProcessing: true, updatedContext };
}

async function handleEndOfTurn(
    ctx: AiProcessingContext,
    currentPlayer: Player
): Promise<{ continueProcessing: boolean; updatedContext: AiProcessingContext }> {
    const endResult = endPlayerTurn(ctx.currentState, currentPlayer);
    if (!endResult.success || !endResult.action) {
        return { continueProcessing: false, updatedContext: ctx };
    }

    const updatedContext = {
        ...ctx,
        currentState: endResult.newState
    };

    await notifyGameAction(ctx.gameId, endResult.newState, endResult.action);

    return { continueProcessing: true, updatedContext };
}

function shouldContinueProcessing(
    currentPlayer: Player | undefined,
    state: GameState,
    turnCount: number,
    maxTurns: number
): boolean {
    return !!(currentPlayer?.isAI && !state.isGameComplete() && turnCount < maxTurns);
}

export async function processAiTurns(
    gameState: GameState,
    gameStorage: GameStorage,
    gameId: string,
    _platform?: App.Platform
): Promise<AiTurnsResult> {
    let ctx: AiProcessingContext = {
        gameStorage,
        gameId,
        currentState: gameState,
        allMoves: []
    };

    let currentPlayer = ctx.currentState.getCurrentPlayer();
    let turnCount = 0;
    const maxTurns = GAME_CONSTANTS.MAX_AI_TURNS;

    logger.debug(`Processing AI turns for game ${gameId}, starting with ${currentPlayer?.name}`);

    while (shouldContinueProcessing(currentPlayer, ctx.currentState, turnCount, maxTurns)) {
        turnCount++;

        try {
            const moveResult = await executeAiMove(ctx.currentState, currentPlayer!);

            if (moveResult.success) {
                const result = await handleSuccessfulMove(ctx, moveResult);
                ctx = result.updatedContext;
                if (!result.continueProcessing) break;
            } else {
                const result = await handleEndOfTurn(ctx, currentPlayer!);
                ctx = result.updatedContext;
                if (!result.continueProcessing) break;
            }

            currentPlayer = ctx.currentState.getCurrentPlayer();
        } catch (error) {
            logger.error('Error processing AI turn:', error);
            break;
        }
    }

    // Safety: if the loop stopped while still on an AI player (e.g. safety limit), end their turn
    // so observers receive an endTurn gameAction and the snapshot advances to the next human.
    currentPlayer = ctx.currentState.getCurrentPlayer();
    if (
        currentPlayer?.isAI &&
        !ctx.currentState.isGameComplete() &&
        turnCount >= maxTurns
    ) {
        const result = await handleEndOfTurn(ctx, currentPlayer);
        ctx = result.updatedContext;
    }

    if (turnCount >= maxTurns) {
        logger.info(
            `AI processing reached safety limit for game ${gameId} (${turnCount} decisions this batch). Game continues; next turn will trigger more.`
        );
    }

    await saveFinalGameState(ctx.gameStorage, ctx.gameId, ctx.currentState);

    return {
        finalState: ctx.currentState,
        allMoves: ctx.allMoves
    };
}
