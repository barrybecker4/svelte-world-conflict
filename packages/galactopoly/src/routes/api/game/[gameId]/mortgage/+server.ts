/**
 * Mortgage/unmortgage property endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; propertyId: number; action: 'mortgage' | 'unmortgage' };

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(platform!);
        const game = await gameStorage.getGame(gameId);

        if (!game || !game.gameState) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const gameState = GalactopolyGameState.fromJSON(game.gameState);
        const playerSlot = parseInt(body.playerId);

        // Mortgage or unmortgage
        let result;
        if (body.action === 'mortgage') {
            result = PropertyManager.mortgageProperty(gameState, playerSlot, body.propertyId);
        } else {
            result = PropertyManager.unmortgageProperty(gameState, playerSlot, body.propertyId);
        }

        if (!result.success) {
            return json({ error: result.error }, { status: 400 });
        }

        // Clear timer if credits are now non-negative
        if (gameState.getPlayerCredits(playerSlot) >= 0) {
            gameState.clearNegativeCreditsTimer(playerSlot);
        }

        // Save game state
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();
        await gameStorage.saveGame(game);

        return json({
            success: true,
            amount: result.amount || result.cost,
            gameState: game.gameState
        });
    } catch (error) {
        logger.error('Error mortgaging property:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to mortgage property' },
            { status: 500 }
        );
    }
};

