/**
 * AI Turn Processing Utilities
 * Shared utilities for processing AI turns across different endpoints
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { AiTurnProcessor } from './AiTurnProcessor';
import { logger } from 'multiplayer-framework/shared';
import type { MovementReplay } from '$lib/game/entities/gameTypes';
import type { GameStorage } from '../storage/GameStorage';
import { persistAndBroadcastSnapshot } from '../api-utils';
import type { ReduceGalactopolyResult } from '$lib/game/actions/reduce';
import type { GalactopolyActionPresentation } from '$lib/game/actions/types';
import { aiActionsToPlayerEvents } from '$lib/game/utils/aiActionPlayerEvents';

/**
 * Animation duration constants matching the client-side animation timings
 * These must match the values in movementAnimationStore.ts
 */
export const ANIMATION_CONSTANTS = {
    DICE_ROLL_DURATION_MS: 1000,
    STEP_DURATION_MS: 300,
    DIAGONAL_DURATION_MS: 1500,
    CLEANUP_DELAY_MS: 500,
    MINIMUM_TURN_DELAY_MS: 1500,
    ANIMATION_BUFFER_MS: 500,
    INTER_AI_BUFFER_MS: 800
} as const;

export function calculateReplayDuration(replay: MovementReplay): number {
    let duration = 0;

    if (replay.diceRoll) {
        duration += ANIMATION_CONSTANTS.DICE_ROLL_DURATION_MS;
    }

    if (replay.isDiagonal) {
        duration += ANIMATION_CONSTANTS.DIAGONAL_DURATION_MS;
    } else {
        duration += replay.spaces * ANIMATION_CONSTANTS.STEP_DURATION_MS;
    }

    duration += ANIMATION_CONSTANTS.CLEANUP_DELAY_MS;

    return duration;
}

export function calculateExpectedAnimationDuration(replays: MovementReplay[]): number {
    if (replays.length === 0) {
        return ANIMATION_CONSTANTS.MINIMUM_TURN_DELAY_MS;
    }

    let totalDuration = 0;
    for (const replay of replays) {
        totalDuration += calculateReplayDuration(replay);
    }

    totalDuration += ANIMATION_CONSTANTS.ANIMATION_BUFFER_MS;

    return Math.max(totalDuration, ANIMATION_CONSTANTS.MINIMUM_TURN_DELAY_MS);
}

function buildAiTurnPresentation(
    currentGameState: GalactopolyGameState,
    currentPlayerSlot: number,
    turnStartTimestamp: number,
    aiResult: Awaited<ReturnType<typeof AiTurnProcessor.processAiTurn>>
): ReduceGalactopolyResult {
    const player = currentGameState.getPlayerBySlot(currentPlayerSlot);
    const playerEvents = player
        ? aiActionsToPlayerEvents(currentPlayerSlot, player.name, player.token, aiResult.actions)
        : [];

    const allReplays = currentGameState.state.recentMovementReplays || [];
    const currentPlayerReplays = allReplays.filter(
        replay => replay.playerSlotIndex === currentPlayerSlot && replay.timestamp >= turnStartTimestamp
    );

    return {
        presentation: {
            movementReplays: currentPlayerReplays.length > 0 ? currentPlayerReplays : undefined,
            playerEvents: playerEvents.length > 0 ? playerEvents : undefined
        }
    };
}

function mergePresentation(
    accumulated: GalactopolyActionPresentation,
    next: ReduceGalactopolyResult
): void {
    if (next.presentation?.playerEvents?.length) {
        accumulated.playerEvents = [...(accumulated.playerEvents ?? []), ...next.presentation.playerEvents];
    }
    if (next.presentation?.movementReplays?.length) {
        accumulated.movementReplays = [
            ...(accumulated.movementReplays ?? []),
            ...next.presentation.movementReplays
        ];
    }
}

function hasPresentationContent(presentation: GalactopolyActionPresentation): boolean {
    return (presentation.playerEvents?.length ?? 0) > 0 || (presentation.movementReplays?.length ?? 0) > 0;
}

export async function processAiTurns(
    gameState: GalactopolyGameState,
    gameId: string,
    gameStorage: GameStorage,
    logPrefix: string = '[ai-turns]',
    platform?: App.Platform
): Promise<{ gameState: GalactopolyGameState; aiActions: any[]; presentation?: GalactopolyActionPresentation }> {
    const aiActions: any[] = [];
    const accumulatedPresentation: GalactopolyActionPresentation = {};
    const maxAiTurns = 10;
    let turnCount = 0;
    let currentGameState = gameState;

    if (currentGameState.state.status === 'COMPLETED') {
        return { gameState: currentGameState, aiActions };
    }

    while (turnCount < maxAiTurns) {
        if (currentGameState.state.status === 'COMPLETED') {
            break;
        }

        const currentPlayer = currentGameState.getCurrentPlayer();
        if (!currentPlayer || !currentPlayer.isAI) {
            break;
        }

        const turnStartTimestamp = Date.now() - 100;

        const aiResult = await AiTurnProcessor.processAiTurn(
            currentGameState,
            currentPlayer.slotIndex,
            gameId,
            gameStorage
        );

        if (aiResult.success) {
            currentGameState = aiResult.gameState;
            aiActions.push(...aiResult.actions);

            if (!currentGameState.state.hasRolled) {
                logger.warn(
                    `AI turn completed but hasRolled is false for player ${currentPlayer.slotIndex}, setting it now`
                );
                currentGameState.state.hasRolled = true;
            }

            const presentation = buildAiTurnPresentation(
                currentGameState,
                currentPlayer.slotIndex,
                turnStartTimestamp,
                aiResult
            );
            mergePresentation(accumulatedPresentation, presentation);

            const allReplays = currentGameState.state.recentMovementReplays || [];
            const currentPlayerReplays = allReplays.filter(
                replay =>
                    replay.playerSlotIndex === currentPlayer.slotIndex && replay.timestamp >= turnStartTimestamp
            );
            const animationDelay = calculateExpectedAnimationDuration(currentPlayerReplays);

            logger.debug(
                `${logPrefix} AI player ${currentPlayer.slotIndex} has ${currentPlayerReplays.length} movement replays, calculated animation delay: ${animationDelay}ms`
            );

            TurnManager.advanceTurn(currentGameState);

            currentGameState.state.actionSeq = (currentGameState.state.actionSeq ?? 0) + 1;

            const updatedGame = await gameStorage.getGameStrong(gameId);
            if (updatedGame) {
                await persistAndBroadcastSnapshot(
                    gameId,
                    updatedGame,
                    currentGameState,
                    gameStorage,
                    platform,
                    presentation
                );
            }

            turnCount++;

            if (currentGameState.state.status === 'COMPLETED') {
                break;
            }

            const nextPlayer = currentGameState.getCurrentPlayer();
            if (nextPlayer?.isAI && turnCount < maxAiTurns) {
                const delayMs = animationDelay + ANIMATION_CONSTANTS.INTER_AI_BUFFER_MS;
                await new Promise(resolve => setTimeout(resolve, delayMs));
            }
        } else {
            logger.error(`AI turn failed: ${aiResult.error}`);
            break;
        }
    }

    return {
        gameState: currentGameState,
        aiActions,
        presentation: hasPresentationContent(accumulatedPresentation) ? accumulatedPresentation : undefined
    };
}
