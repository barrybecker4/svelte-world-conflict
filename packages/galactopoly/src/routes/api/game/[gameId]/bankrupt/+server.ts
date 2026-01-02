/**
 * Bankruptcy endpoint - allows a player to resign from the game
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string };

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

        // Validate that player exists and is not already eliminated
        const player = gameState.getPlayerBySlot(playerSlot);
        if (!player) {
            return json({ error: 'Player not found' }, { status: 404 });
        }

        if (gameState.isPlayerEliminated(playerSlot)) {
            return json({ error: 'Player is already eliminated' }, { status: 400 });
        }

        // Clear negative credits timer
        gameState.clearNegativeCreditsTimer(playerSlot);

        // Eliminate the player (this handles properties, buildings, and turn advancement)
        TurnManager.eliminatePlayer(gameState, playerSlot);

        // Set player credits to 0 (credits are returned to bank by elimination)
        gameState.state.playerCredits[playerSlot] = 0;

        // Save game state
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();
        await gameStorage.saveGame(game);

        // Notify via WebSocket
        try {
            await WebSocketNotifications.notifyGameUpdate(gameId, game.gameState);
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }

        return json({
            success: true,
            gameState: game.gameState
        });
    } catch (error) {
        logger.error('Error processing bankruptcy:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to process bankruptcy' },
            { status: 500 }
        );
    }
};

