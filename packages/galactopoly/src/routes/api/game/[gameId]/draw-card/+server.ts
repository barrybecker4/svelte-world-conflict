/**
 * Draw card endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { CardManager } from '$lib/game/mechanics/CardManager';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string; cardType: 'random-events' | 'social-admin' };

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

        // Draw card
        const card = body.cardType === 'random-events'
            ? CardManager.drawChanceCard(gameState)
            : CardManager.drawSocialAdminCard(gameState);

        // Execute card action (except move, money, and jail actions, which are executed when user clicks button)
        let result = null;
        if (card.action.type !== 'move' && card.action.type !== 'money' && card.action.type !== 'jail') {
            result = CardManager.executeCardAction(gameState, playerSlot, card);
            if (!result.success) {
                return json({ error: result.error }, { status: 400 });
            }
        }

        // Save game state
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();
        await gameStorage.saveGame(game);

        const player = gameState.getPlayerBySlot(playerSlot);
        const cardTypeName = body.cardType === 'random-events' ? 'Random Events' : 'Social Admin';
        const playerEvent = player
            ? {
                  id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                  timestamp: Date.now(),
                  playerSlotIndex: playerSlot,
                  playerName: player.name,
                  playerToken: player.token,
                  eventType: 'draw-card' as const,
                  message: `<strong>${player.name}</strong> draws a ${cardTypeName} card`
              }
            : undefined;

        // Notify via WebSocket (state + event)
        try {
            await WebSocketNotifications.notifyGameUpdate(
                gameId,
                game.gameState,
                'draw-card',
                playerEvent ? [playerEvent] : undefined
            );
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }

        return json({
            success: true,
            card,
            result,
            gameState: game.gameState,
            playerEvent
        });
    } catch (error) {
        logger.error('Error drawing card:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to draw card' },
            { status: 500 }
        );
    }
};

