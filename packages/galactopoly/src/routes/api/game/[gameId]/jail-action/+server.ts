/**
 * Jail action endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { JailManager } from '$lib/game/mechanics/JailManager';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { 
            playerId: string; 
            action: 'pay' | 'use-card' | 'roll-doubles' 
        };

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

        // Execute jail action
        let result;
        if (body.action === 'pay') {
            result = JailManager.payToGetOut(gameState, playerSlot);
        } else if (body.action === 'use-card') {
            result = JailManager.useGetOutOfJailCard(gameState, playerSlot);
        } else if (body.action === 'roll-doubles') {
            result = JailManager.rollDoubles(gameState, playerSlot);
        } else {
            return json({ error: 'Invalid jail action' }, { status: 400 });
        }

        // For roll-doubles, even if they didn't roll doubles, it's still a valid action
        // (they just didn't get out of jail). Only return error for actual errors.
        if (!result.success && result.error) {
            return json({ error: result.error }, { status: 400 });
        }

        // Save game state
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();
        await gameStorage.saveGame(game);

        const player = gameState.getPlayerBySlot(playerSlot);
        const stillInJail = gameState.isPlayerInJail(playerSlot);
        const success = body.action === 'roll-doubles' ? !stillInJail : true;
        const playerEvent = player
            ? {
                  id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
                  timestamp: Date.now(),
                  playerSlotIndex: playerSlot,
                  playerName: player.name,
                  playerToken: player.token,
                  eventType: 'jail-action' as const,
                  message:
                      body.action === 'pay'
                          ? `<strong>${player.name}</strong> pays 50 credits to get out of jail`
                          : body.action === 'use-card'
                            ? `<strong>${player.name}</strong> uses a Get Out of Jail Free card`
                            : success
                              ? `<strong>${player.name}</strong> rolls doubles and gets out of jail`
                              : `<strong>${player.name}</strong> attempts to roll doubles`
              }
            : undefined;

        // Notify via WebSocket
        try {
            await WebSocketNotifications.notifyGameUpdate(
                gameId,
                game.gameState,
                'jail-action',
                playerEvent ? [playerEvent] : undefined
            );
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }

        return json({
            success: true,
            isDoubles: (result as any).isDoubles || false,
            stillInJail,
            gameState: game.gameState,
            playerEvent
        });
    } catch (error) {
        logger.error('Error executing jail action:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to execute jail action' },
            { status: 500 }
        );
    }
};

