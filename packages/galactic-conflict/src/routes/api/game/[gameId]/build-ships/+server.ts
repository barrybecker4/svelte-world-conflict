/**
 * API endpoint to build ships at a planet
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '#lib/server/storage/GameStorage.js';
import { loadActiveGame, persistAndBroadcastAction, withRetry } from '#lib/server/api-utils.js';
import { logger } from 'multiplayer-framework/shared';
import type { GalacticConflictAction } from '#lib/game/actions/types.js';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { requirePlatform } from 'multiplayer-framework/server';

interface BuildShipsRequest {
    playerId: number;
    planetId: number;
    shipCount: number;
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as BuildShipsRequest;
        const { playerId, planetId, shipCount } = body;

        if (playerId === undefined) {
            return json({ error: 'Player ID is required' }, { status: 400 });
        }
        if (planetId === undefined) {
            return json({ error: 'Planet ID is required' }, { status: 400 });
        }
        if (!shipCount || shipCount < 1) {
            return json({ error: 'Ship count must be at least 1' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(requirePlatform(platform));

        const result = await withRetry(
            async () => {
                const { gameRecord, gameState, expectedLastUpdateAt } = await loadActiveGame(gameStorage, gameId);
                const stateData = gameState.toJSON();

                const action: GalacticConflictAction = {
                    type: 'buildShips',
                    slotIndex: playerId,
                    planetId,
                    shipCount
                };

                await persistAndBroadcastAction(
                    gameId,
                    gameRecord,
                    stateData,
                    action,
                    gameStorage,
                    expectedLastUpdateAt
                );

                const planet = stateData.planets.find(p => p.id === planetId);
                const updatedPlanet = stateData.planets.find(p => p.id === planetId);
                const newPlayerResources = stateData.resourcesByPlayer[playerId] ?? 0;
                const totalCost = shipCount * GALACTIC_CONSTANTS.SHIP_COST;

                logger.debug(
                    `Built ${shipCount} ships at planet ${planetId}, cost: ${totalCost}, remaining resources: ${newPlayerResources}`
                );

                return {
                    newShipCount: updatedPlanet?.ships,
                    newPlayerResources,
                    planetName: planet?.name ?? 'Unknown',
                    cost: totalCost
                };
            },
            { operationName: 'build-ships' }
        );

        return json({
            success: true,
            newShipCount: result.newShipCount,
            newPlayerResources: result.newPlayerResources,
            message: `Built ${shipCount} ships at ${result.planetName} for ${result.cost} resources`
        });
    } catch (error) {
        if (error instanceof VersionConflictError) {
            return json({ error: 'Server busy - please try again' }, { status: 409 });
        }
        if (error instanceof Error) {
            logger.warn(`Build ships failed: ${error.message}`);
            return json({ error: error.message }, { status: 400 });
        }
        logger.error('Build ships unknown error:', error);
        return json({ error: 'An unexpected error occurred' }, { status: 500 });
    }
};
