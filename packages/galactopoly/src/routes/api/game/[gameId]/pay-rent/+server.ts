/**
 * Pay rent endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { RentCalculator } from '$lib/game/mechanics/RentCalculator';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { formatCredits } from '$lib/utils/formatUtils';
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

        // Validate property exists (check regular properties, spaceports, and utilities)
        const property = gameState.state.properties.find(p => p.id === body.propertyId);
        const isSpaceport = SPACEPORT_PROPERTIES.some(sp => sp.id === body.propertyId);
        const isUtility = UTILITY_PROPERTIES.some(u => u.id === body.propertyId);
        if (!property && !isSpaceport && !isUtility) {
            return json({ error: 'Invalid property ID' }, { status: 400 });
        }

        // Get property owner
        const owner = gameState.getPropertyOwner(body.propertyId);
        if (owner === undefined) {
            return json({ 
                error: 'Property is not owned. It may have been sold or the game state may be out of sync.' 
            }, { status: 400 });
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

        // Pay rent (allow negative credits)
        gameState.forceSubtractCredits(playerSlot, rent);
        gameState.addCredits(owner, rent);

        // Set timer if credits are now negative
        if (gameState.getPlayerCredits(playerSlot) < 0) {
            gameState.setNegativeCreditsTimer(playerSlot, Date.now());
        }

        // Save game state
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();
        await gameStorage.saveGame(game);

        // Build + broadcast player event
        const payer = gameState.getPlayerBySlot(playerSlot);
        const ownerPlayer = gameState.getPlayerBySlot(owner);
        const propertyName =
            gameState.state.properties.find(p => p.id === body.propertyId)?.name ||
            SPACEPORT_PROPERTIES.find(p => p.id === body.propertyId)?.name ||
            UTILITY_PROPERTIES.find(p => p.id === body.propertyId)?.name ||
            undefined;

        const playerEvent = payer
            ? {
                  id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                  timestamp: Date.now(),
                  playerSlotIndex: playerSlot,
                  playerName: payer.name,
                  playerToken: payer.token,
                  eventType: 'pay-rent' as const,
                  message:
                      `<strong>${payer.name}</strong> pays <strong>${ownerPlayer?.name || 'player'}</strong> ` +
                      `${formatCredits(rent)} credits in rent` +
                      (propertyName ? ` for <strong>${propertyName}</strong>` : '')
              }
            : undefined;

        try {
            await WebSocketNotifications.notifyGameUpdate(
                gameId,
                game.gameState,
                'pay-rent',
                playerEvent ? [playerEvent] : undefined
            );
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }

        return json({
            success: true,
            rent,
            gameState: game.gameState,
            playerEvent
        });
    } catch (error) {
        logger.error('Error paying rent:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to pay rent' },
            { status: 500 }
        );
    }
};

