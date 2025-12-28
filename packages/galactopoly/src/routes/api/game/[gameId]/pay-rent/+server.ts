/**
 * Pay rent endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { RentCalculator } from '$lib/game/mechanics/RentCalculator';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; propertyId: number; diceRoll?: number };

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

        // Get property owner
        const owner = gameState.getPropertyOwner(body.propertyId);
        if (!owner) {
            return json({ error: 'Property is not owned' }, { status: 400 });
        }

        if (owner === playerSlot) {
            return json({ error: 'Cannot pay rent to yourself' }, { status: 400 });
        }

        // Calculate rent
        const rent = RentCalculator.calculateRent(
            gameState,
            body.propertyId,
            owner,
            body.diceRoll
        );

        // Pay rent
        if (!gameState.subtractCredits(playerSlot, rent)) {
            return json({ error: 'Insufficient credits to pay rent' }, { status: 400 });
        }

        gameState.addCredits(owner, rent);

        // Save game state
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();
        await gameStorage.saveGame(game);

        return json({
            success: true,
            rent,
            gameState: game.gameState
        });
    } catch (error) {
        logger.error('Error paying rent:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to pay rent' },
            { status: 500 }
        );
    }
};

