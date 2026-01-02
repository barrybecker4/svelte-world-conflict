/**
 * Buy property endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { formatCredits } from '$lib/utils/formatUtils';
import { logger } from 'multiplayer-framework/shared';
import { getPropertyById } from '$lib/game/constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; propertyId: number };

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

        // Validate turn
        if (gameState.currentPlayerSlot !== playerSlot) {
            return json({ error: 'Not your turn' }, { status: 400 });
        }

        // Buy property
        const result = PropertyManager.buyProperty(gameState, playerSlot, body.propertyId);

        if (!result.success) {
            return json({ error: result.error }, { status: 400 });
        }

        // Save game state
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();
        await gameStorage.saveGame(game);

        // Build + broadcast player event (so other humans see it)
        const player = gameState.getPlayerBySlot(playerSlot);
        
        // Get property name and base price (handles all property types: regular, spaceport, utility)
        let propertyName = 'property';
        const basePrice = PropertyManager.getPropertyPrice(gameState, body.propertyId);
        
        if (basePrice > 0) {
            // Try to get property name from regular properties
            const property = getPropertyById(body.propertyId);
            if (property) {
                propertyName = property.name;
            } else {
                // Check spaceports
                const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === body.propertyId);
                if (spaceport) {
                    propertyName = spaceport.name;
                } else {
                    // Check utilities
                    const utility = UTILITY_PROPERTIES.find(u => u.id === body.propertyId);
                    if (utility) {
                        propertyName = utility.name;
                    }
                }
            }
        }
        
        // Calculate adjusted price with multiplier
        const price = Math.floor(basePrice * (gameState.state.settings?.planetsCostMultiple || 1));
        const playerEvent = player
            ? {
                  id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                  timestamp: Date.now(),
                  playerSlotIndex: playerSlot,
                  playerName: player.name,
                  playerToken: player.token,
                  eventType: 'buy-property' as const,
                  message: `<strong>${player.name}</strong> buys <strong>${propertyName}</strong> for ${formatCredits(price)}`
              }
            : undefined;

        try {
            await WebSocketNotifications.notifyGameUpdate(
                gameId,
                game.gameState,
                'buy-property',
                playerEvent ? [playerEvent] : undefined
            );
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }

        return json({
            success: true,
            gameState: game.gameState,
            playerEvent
        });
    } catch (error) {
        logger.error('Error buying property:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to buy property' },
            { status: 500 }
        );
    }
};

