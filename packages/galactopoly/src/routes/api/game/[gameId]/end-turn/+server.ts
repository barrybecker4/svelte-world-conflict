/**
 * End turn endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { AiTurnProcessor } from '$lib/server/ai/AiTurnProcessor';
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

        // Validate turn
        if (gameState.currentPlayerSlot !== playerSlot) {
            return json({ error: 'Not your turn' }, { status: 400 });
        }

        if (!TurnManager.canEndTurn(gameState, playerSlot)) {
            return json({ error: 'Cannot end turn yet' }, { status: 400 });
        }

        // Advance turn
        TurnManager.advanceTurn(gameState);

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

        // Process AI turns if next player is AI
        const aiActions: any[] = [];
        let maxAiTurns = 10; // Prevent infinite loops
        let turnCount = 0;
        const AI_TURN_DELAY_MS = 4000; // Delay between AI turns to make them appear sequential

        while (turnCount < maxAiTurns) {
            const currentPlayer = gameState.getCurrentPlayer();
            if (!currentPlayer || !currentPlayer.isAI) {
                break; // Next player is human, stop processing
            }

            // Process AI turn
            const aiResult = await AiTurnProcessor.processAiTurn(
                gameState,
                currentPlayer.slotIndex,
                gameId,
                gameStorage
            );

            if (aiResult.success) {
                // Collect AI actions for response
                aiActions.push(...aiResult.actions);

                // Broadcast update with AI actions BEFORE advancing turn
                // This ensures the client shows the AI as current player during their turn
                try {
                    await WebSocketNotifications.notifyAiAction(gameId, gameState.toJSON(), aiResult.actions);
                } catch (wsError) {
                    logger.warn('WebSocket notification failed:', wsError);
                }

                // Advance turn after AI completes (and after notifying)
                TurnManager.advanceTurn(gameState);

                // Save updated state
                const updatedGame = await gameStorage.getGame(gameId);
                if (updatedGame) {
                    updatedGame.gameState = gameState.toJSON();
                    updatedGame.lastUpdateAt = Date.now();
                    await gameStorage.saveGame(updatedGame);
                }

                turnCount++;

                // Add delay before next AI turn (except after the last AI turn)
                // This makes AI players appear to play one after another, not all at once
                const nextPlayer = gameState.getCurrentPlayer();
                if (nextPlayer?.isAI && turnCount < maxAiTurns) {
                    await new Promise(resolve => setTimeout(resolve, AI_TURN_DELAY_MS));
                }
            } else {
                logger.error(`AI turn failed: ${aiResult.error}`);
                break;
            }
        }

        // Use the in-memory gameState which includes all movement replays from AI turns
        // Don't retrieve from storage as it might be stale or missing replays
        const finalGameState = gameState.toJSON();

        // If we processed any AI turns, send a final update with the current state
        // This ensures the next player (human) is notified it's their turn
        if (aiActions.length > 0) {
            try {
                await WebSocketNotifications.notifyGameUpdate(gameId, finalGameState);
            } catch (wsError) {
                logger.warn('WebSocket notification failed:', wsError);
            }
        }

        return json({
            success: true,
            gameState: finalGameState,
            aiActions: aiActions.length > 0 ? aiActions : undefined
        });
    } catch (error) {
        logger.error('Error ending turn:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to end turn' },
            { status: 500 }
        );
    }
};

