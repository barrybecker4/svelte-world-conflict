/**
 * API endpoint to send an armada from one planet to another
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '#lib/server/storage/GameStorage.js';
import { loadActiveGame, persistAndBroadcastAction, withRetry } from '#lib/server/api-utils.js';
import { logger } from 'multiplayer-framework/shared';
import { processGameEvents } from '#lib/server/processing/EventProcessor.js';
import type { GalacticConflictAction } from '#lib/game/actions/types.js';
import { v4 as uuidv4 } from 'uuid';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerId?: number;
            sourcePlanetId?: number;
            destinationPlanetId?: number;
            shipCount?: number;
        };
        const { playerId, sourcePlanetId, destinationPlanetId, shipCount } = body;

        if (playerId === undefined) {
            return json({ error: 'Player ID is required' }, { status: 400 });
        }
        if (sourcePlanetId === undefined) {
            return json({ error: 'Source planet ID is required' }, { status: 400 });
        }
        if (destinationPlanetId === undefined) {
            return json({ error: 'Destination planet ID is required' }, { status: 400 });
        }
        if (!shipCount || shipCount < 1) {
            return json({ error: 'Ship count must be at least 1' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(requirePlatform(platform));

        const result = await withRetry(
            async () => {
                const { gameRecord, gameState, expectedLastUpdateAt } = await loadActiveGame(gameStorage, gameId);
                const stateData = gameState.toJSON();
                const departureTime = Date.now();

                const action: GalacticConflictAction = {
                    type: 'sendArmada',
                    slotIndex: playerId,
                    sourcePlanetId,
                    destinationPlanetId,
                    shipCount,
                    armadaId: uuidv4(),
                    departureTime
                };

                await persistAndBroadcastAction(
                    gameId,
                    gameRecord,
                    stateData,
                    action,
                    gameStorage,
                    expectedLastUpdateAt
                );

                const sourcePlanet = stateData.planets.find(p => p.id === sourcePlanetId);
                const destinationPlanet = stateData.planets.find(p => p.id === destinationPlanetId);
                const armada = stateData.armadas.find(a => a.id === action.armadaId);

                logger.debug(`Armada sent: ${shipCount} ships from planet ${sourcePlanetId} to ${destinationPlanetId}`);

                try {
                    await processGameEvents(gameId, gameStorage, requirePlatform(platform), Date.now());
                } catch (error) {
                    logger.debug(`[send-armada] Event processing after armada send failed (non-critical):`, error);
                }

                return {
                    armada,
                    sourcePlanetName: sourcePlanet?.name ?? 'Unknown',
                    destinationPlanetName: destinationPlanet?.name ?? 'Unknown'
                };
            },
            { operationName: 'send-armada' }
        );

        return json({
            success: true,
            message: `Sent ${shipCount} ships from ${result.sourcePlanetName} to ${result.destinationPlanetName}`,
            armada: result.armada
        });
    } catch (error) {
        if (error instanceof VersionConflictError) {
            return json({ error: 'Server busy - please try again' }, { status: 409 });
        }
        if (error instanceof Error) {
            logger.warn(`Send armada failed: ${error.message}`);
            return json({ error: error.message }, { status: 400 });
        }
        logger.error('Send armada unknown error:', error);
        return json({ error: 'An unexpected error occurred' }, { status: 500 });
    }
};
