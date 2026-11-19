/**
 * Generic event processor for Galactic Conflict games
 * Processes game events (armada arrivals, battles, resource ticks) and broadcasts updates
 */

import { GameStorage, VersionConflictError } from '../storage';
import type { GameRecord } from '../storage';
import { GalacticGameState } from '#lib/game/state/GalacticGameState.js';
import { logger } from 'multiplayer-framework/shared';
import {
    captureGameStateBefore,
    captureGameStateAfter,
    detectGameStateChanges,
    type GameStateSnapshot
} from '../utils/detectGameStateChanges';
import { formatEndResult } from '../utils/gameStateFormatters';
import type { GalacticGameStateData } from '#lib/game/entities/gameTypes.js';
import type { GalacticConflictAction, AdvanceSimulationPresentation } from '#lib/game/actions/types.js';
import { reduceGalacticConflict } from '#lib/game/actions/reduce.js';
import { persistAndBroadcastAction } from '#lib/server/api-utils.js';
import type { ReduceGalacticConflictResult } from '#lib/game/actions/reduce.js';

const EVENT_PROCESSING_TIME_BUFFER_MS = 100;

export interface ProcessGameEventsResult {
    processed: boolean;
    presentation?: AdvanceSimulationPresentation;
    gameState?: GalacticGameStateData;
    actionSeq?: number;
}

function resolveSimulationTime(stateData: GalacticGameStateData, currentTime?: number): number {
    if (currentTime !== undefined) {
        return currentTime;
    }
    const baselineTime = stateData.lastUpdateTime + EVENT_PROCESSING_TIME_BUFFER_MS;
    return Math.max(baselineTime, Date.now());
}

async function loadAndValidateGame(
    gameId: string,
    gameStorage: GameStorage
): Promise<{ gameRecord: GameRecord; gameState: GalacticGameState; expectedLastUpdateAt: number } | null> {
    const gameRecord = await gameStorage.loadGame(gameId);

    if (!gameRecord) {
        logger.warn(`[EventProcessor] Game ${gameId} not found`);
        return null;
    }

    if (gameRecord.status !== 'ACTIVE' || !gameRecord.gameState) {
        return null;
    }

    const gameState = GalacticGameState.fromJSON(gameRecord.gameState);
    return { gameRecord, gameState, expectedLastUpdateAt: gameRecord.lastUpdateAt };
}

function simulationWouldChange(stateData: GalacticGameStateData, atTime: number): boolean {
    const clone = JSON.parse(JSON.stringify(stateData)) as GalacticGameStateData;
    const gs = GalacticGameState.fromJSON(clone);
    const stateBefore = captureGameStateBefore(gs);

    const action: GalacticConflictAction = { type: 'advanceSimulation', atTime };
    reduceGalacticConflict(clone, action);

    const gsAfter = GalacticGameState.fromJSON(clone);
    const stateAfter = captureGameStateAfter(gsAfter);
    return detectGameStateChanges(stateBefore, stateAfter);
}

function logProcessingResults(
    gameId: string,
    stateBefore: GameStateSnapshot,
    stateAfter: GameStateSnapshot,
    retryCount: number
): void {
    const replaysAdded = stateAfter.replays - stateBefore.replays;
    const armadasArrived = stateBefore.armadas - stateAfter.armadas;
    logger.info(
        `[EventProcessor] Processed events for game ${gameId}: ` +
            `${replaysAdded} new replays, ` +
            `${armadasArrived} armadas arrived, ` +
            `status: ${stateBefore.status} -> ${stateAfter.status}, ` +
            `endResult: ${formatEndResult(stateBefore.endResult)} -> ${formatEndResult(stateAfter.endResult)}, ` +
            `lastUpdate: ${stateBefore.lastUpdateTime} -> ${stateAfter.lastUpdateTime}` +
            (retryCount > 0 ? ` (retry ${retryCount})` : '')
    );
}

async function applySimulationAndBroadcast(
    gameId: string,
    gameRecord: GameRecord,
    stateData: GalacticGameStateData,
    atTime: number,
    gameStorage: GameStorage,
    expectedLastUpdateAt: number,
    stateBefore: GameStateSnapshot
): Promise<{ result: ReduceGalacticConflictResult; stateData: GalacticGameStateData }> {
    const action: GalacticConflictAction = { type: 'advanceSimulation', atTime };
    const result = await persistAndBroadcastAction(
        gameId,
        gameRecord,
        stateData,
        action,
        gameStorage,
        expectedLastUpdateAt
    );

    const gsAfter = GalacticGameState.fromJSON(stateData);
    const stateAfter = captureGameStateAfter(gsAfter);
    logProcessingResults(gameId, stateBefore, stateAfter, 0);
    return { result, stateData };
}

async function broadcastAndSaveChanges(
    gameId: string,
    gameRecord: GameRecord,
    gameState: GalacticGameState,
    atTime: number,
    gameStorage: GameStorage,
    expectedLastUpdateAt: number
): Promise<{ result: ReduceGalacticConflictResult; stateData: GalacticGameStateData } | null> {
    const MAX_RETRIES = 2;
    let currentRecord = gameRecord;
    let currentState = gameState;
    let currentExpectedVersion = expectedLastUpdateAt;
    let currentAtTime = atTime;

    for (let retryCount = 0; retryCount <= MAX_RETRIES; retryCount++) {
        try {
            const stateData = currentState.toJSON();
            const stateBefore = captureGameStateBefore(currentState);

            if (!simulationWouldChange(stateData, currentAtTime)) {
                logger.debug(`[EventProcessor] No changes detected for game ${gameId} on retry ${retryCount}`);
                return null;
            }

            return await applySimulationAndBroadcast(
                gameId,
                currentRecord,
                stateData,
                currentAtTime,
                gameStorage,
                currentExpectedVersion,
                stateBefore
            );
        } catch (error) {
            if (!(error instanceof VersionConflictError) || retryCount >= MAX_RETRIES) {
                if (error instanceof VersionConflictError) {
                    logger.debug(
                        `[EventProcessor] Version conflict for game ${gameId} after ${MAX_RETRIES} retries, skipping.`
                    );
                } else {
                    throw error;
                }
                return null;
            }

            logger.debug(
                `[EventProcessor] Version conflict for game ${gameId} (attempt ${retryCount + 1}/${MAX_RETRIES}), reloading.`
            );

            const reloaded = await loadAndValidateGame(gameId, gameStorage);
            if (!reloaded) {
                logger.warn(`[EventProcessor] Could not reload game ${gameId} for retry`);
                return null;
            }

            currentRecord = reloaded.gameRecord;
            currentState = reloaded.gameState;
            currentExpectedVersion = reloaded.expectedLastUpdateAt;
            currentAtTime = resolveSimulationTime(reloaded.gameState.toJSON(), undefined);
        }
    }
    return null;
}

export async function processGameEvents(
    gameId: string,
    gameStorage: GameStorage,
    _platform: App.Platform,
    currentTime?: number
): Promise<ProcessGameEventsResult> {
    try {
        const loaded = await loadAndValidateGame(gameId, gameStorage);
        if (!loaded) {
            return { processed: false };
        }

        const { gameRecord, gameState, expectedLastUpdateAt } = loaded;
        const stateData = gameState.toJSON();
        const atTime = resolveSimulationTime(stateData, currentTime);
        const stateBefore = captureGameStateBefore(gameState);

        if (!simulationWouldChange(stateData, atTime)) {
            logger.debug(
                `[EventProcessor] No changes detected for game ${gameId} (replays: ${stateBefore.replays}, armadas: ${stateBefore.armadas}, status: ${stateBefore.status})`
            );
            return { processed: false };
        }

        const saved = await broadcastAndSaveChanges(
            gameId,
            gameRecord,
            gameState,
            atTime,
            gameStorage,
            expectedLastUpdateAt
        );

        if (!saved) {
            return { processed: false };
        }

        return {
            processed: true,
            presentation: saved.result.presentation,
            gameState: saved.stateData,
            actionSeq: saved.stateData.actionSeq ?? 0
        };
    } catch (error) {
        logger.error(`[EventProcessor] Error processing events for game ${gameId}:`, error);
        return { processed: false };
    }
}
