/**
 * Decline property purchase endpoint (broadcast-only event)
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';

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

        // Validate turn (decline only makes sense for current player)
        if (gameState.currentPlayerSlot !== playerSlot) {
            return json({ error: 'Not your turn' }, { status: 400 });
        }

        const player = gameState.getPlayerBySlot(playerSlot);
        const propertyName = gameState.state.properties.find(p => p.id === body.propertyId)?.name || 'property';

        const playerEvent = player
            ? {
                  id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                  timestamp: Date.now(),
                  playerSlotIndex: playerSlot,
                  playerName: player.name,
                  playerToken: player.token,
                  eventType: 'decline-property' as const,
                  message: `<strong>${player.name}</strong> declines to buy <strong>${propertyName}</strong>`
              }
            : undefined;

        try {
            await WebSocketNotifications.notifyGameUpdate(
                gameId,
                game.gameState,
                'decline-property',
                playerEvent ? [playerEvent] : undefined
            );
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }

        return json({ success: true, gameState: game.gameState, playerEvent });
    } catch (error) {
        logger.error('Error declining property:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to decline property' },
            { status: 500 }
        );
    }
};


