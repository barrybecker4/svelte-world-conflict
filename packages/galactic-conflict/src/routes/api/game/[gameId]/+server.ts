/**
 * API endpoint to get game state
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError, type GameRecord } from '#lib/server/storage/GameStorage.js';
import { GalacticGameState } from '#lib/game/state/GalacticGameState.js';
import { handleApiError, persistAndBroadcastAction } from '#lib/server/api-utils.js';
import { logger } from 'multiplayer-framework/shared';
import {
    captureGameStateBefore,
    captureGameStateAfter,
    detectGameStateChanges
} from '#lib/server/utils/detectGameStateChanges.js';
import type { GalacticGameStateData } from '#lib/game/entities/gameTypes.js';
import type { GalacticConflictAction, AdvanceSimulationPresentation } from '#lib/game/actions/types.js';
import { reduceGalacticConflict } from '#lib/game/actions/reduce.js';

const EVENT_PROCESSING_TIME_BUFFER_MS = 100;

function resolveSimulationTime(stateData: GalacticGameStateData): number {
    const baselineTime = stateData.lastUpdateTime + EVENT_PROCESSING_TIME_BUFFER_MS;
    return Math.max(baselineTime, Date.now());
}

function simulationWouldChange(stateData: GalacticGameStateData, atTime: number): boolean {
    const clone = JSON.parse(JSON.stringify(stateData)) as GalacticGameStateData;
    const gs = GalacticGameState.fromJSON(clone);
    const stateBefore = captureGameStateBefore(gs);
    reduceGalacticConflict(clone, { type: 'advanceSimulation', atTime });
    const gsAfter = GalacticGameState.fromJSON(clone);
    const stateAfter = captureGameStateAfter(gsAfter);
    return detectGameStateChanges(stateBefore, stateAfter);
}

async function processAndPersistIfNeeded(
    gameId: string,
    gameRecord: GameRecord,
    stateData: GalacticGameStateData,
    gameStorage: GameStorage,
    expectedLastUpdateAt: number
): Promise<{ state: GalacticGameStateData; presentation?: AdvanceSimulationPresentation }> {
    const atTime = resolveSimulationTime(stateData);
    if (!simulationWouldChange(stateData, atTime)) {
        return { state: stateData };
    }

    const action: GalacticConflictAction = { type: 'advanceSimulation', atTime };
    try {
        const result = await persistAndBroadcastAction(
            gameId,
            gameRecord,
            stateData,
            action,
            gameStorage,
            expectedLastUpdateAt
        );
        return { state: stateData, presentation: result.presentation };
    } catch (error) {
        if (error instanceof VersionConflictError) {
            logger.debug(`[GET /game] Version conflict detected, skipping save.`);
            return { state: gameRecord.gameState! };
        }
        throw error;
    }
}

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;

        if (!platform) {
            logger.error('[GET /game] Platform not available');
            return json({ error: 'Platform not available' }, { status: 503 });
        }

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(platform);
        const gameRecord = await gameStorage.loadGame(gameId);

        if (!gameRecord) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (gameRecord.status === 'PENDING') {
            return json({
                gameId: gameRecord.gameId,
                roomCode: gameRecord.roomCode,
                status: gameRecord.status,
                hostSlotIndex: gameRecord.hostSlotIndex ?? gameRecord.players.find(p => !p.isAI)?.slotIndex,
                players: gameRecord.players.map(p => ({ slotIndex: p.slotIndex, name: p.name, isAI: p.isAI })),
                pendingConfiguration: gameRecord.pendingConfiguration,
                createdAt: gameRecord.createdAt,
                rematchArrivedSlots: gameRecord.rematchArrivedSlots
            });
        }

        if (gameRecord.status === 'ACTIVE') {
            if (!gameRecord.gameState) {
                logger.error(`[GET /game] Game ${gameId} is ACTIVE but has no gameState`);
                return json({ error: 'Game state is missing' }, { status: 500 });
            }

            try {
                const expectedLastUpdateAt = gameRecord.lastUpdateAt;
                const stateData = JSON.parse(JSON.stringify(gameRecord.gameState)) as GalacticGameStateData;
                const updated = await processAndPersistIfNeeded(
                    gameId,
                    gameRecord,
                    stateData,
                    gameStorage,
                    expectedLastUpdateAt
                );

                return json({
                    gameId: gameRecord.gameId,
                    status: updated.state.status,
                    gameState: updated.state,
                    actionSeq: updated.state.actionSeq ?? 0,
                    presentation: updated.presentation
                });
            } catch (processingError) {
                logger.error(`[GET /game] Error processing game state for ${gameId}:`, processingError);
                return json({
                    gameId: gameRecord.gameId,
                    status: gameRecord.status,
                    gameState: gameRecord.gameState,
                    actionSeq: gameRecord.gameState.actionSeq ?? 0
                });
            }
        }

        return json({
            gameId: gameRecord.gameId,
            status: gameRecord.status,
            gameState: gameRecord.gameState,
            actionSeq: gameRecord.gameState?.actionSeq ?? 0,
            rematchGameId: gameRecord.rematchGameId
        });
    } catch (error) {
        return handleApiError(error, 'getting game', { platform });
    }
};
