/**
 * Bankruptcy endpoint - allows a player to resign from the game
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import {
    validateAndLoadGame,
    saveGameState,
    notifyGameUpdate,
    handleApiError,
    createPlayerEvent
} from '$lib/server/api-utils';
import { formatPlayerNameForLog } from '$lib/utils/logMessageUtils';
import { processAiTurns } from '$lib/server/ai/aiTurnProcessingUtils';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerId: string };

        // Validate and load game
        const validation = await validateAndLoadGame(gameId, platform, false);
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState } = validation;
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

        // Check if game ended after elimination (only one player remains)
        const gameEndedAfterElimination = gameState.state.status === 'COMPLETED';

        // Create bankruptcy event
        const bankruptcyEvent = createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'bankrupt',
            `${formatPlayerNameForLog(player.name, playerSlot)} went bankrupt and was eliminated.`
        );

        // Save game state
        await saveGameState(game, gameState, gameStorage, platform);

        // Notify via WebSocket with bankruptcy event
        await notifyGameUpdate(gameId!, game.gameState, 'bankrupt', [bankruptcyEvent]);

        // If game ended, return early - no need to process AI turns
        if (gameEndedAfterElimination) {
            return json({
                success: true,
                gameState: game.gameState,
                aiActions: undefined
            });
        }

        // Process AI turns if next player is AI
        const { gameState: finalGameState, aiActions } = await processAiTurns(
            gameState,
            gameId!,
            gameStorage,
            '[bankrupt]'
        );

        // Check if game should end (e.g., only one AI player remains after all others bankrupted)
        TurnManager.checkAndEndGameIfNeeded(finalGameState);

        // Save game state if game was ended
        if (finalGameState.state.status === 'COMPLETED') {
            // Reload game to get latest state before saving
            const updatedGame = await gameStorage.getGameStrong(gameId!);
            if (updatedGame) {
                updatedGame.gameState = finalGameState.toJSON();
                updatedGame.status = 'COMPLETED';
                await gameStorage.saveGameStrong(updatedGame, updatedGame.lastUpdateAt);

                // Record stats for completed game
                if (platform) {
                    try {
                        const { GameStatsService } = await import('$lib/server/storage/GameStatsService');
                        const statsService = GameStatsService.create(platform);
                        await statsService.recordGameCompleted(updatedGame);
                    } catch (error) {
                        logger.error('Error recording game completion stats:', error);
                    }
                }
            }
        }

        // Use the in-memory gameState which includes all movement replays from AI turns
        // Don't retrieve from storage as it might be stale or missing replays
        const finalGameStateJson = finalGameState.toJSON();

        // Always send a final update with the current state
        // This ensures the next player (human or AI) is notified it's their turn
        // This is especially important when transitioning from AI to human player
        await notifyGameUpdate(gameId!, finalGameStateJson);

        return json({
            success: true,
            gameState: finalGameStateJson,
            aiActions: aiActions.length > 0 ? aiActions : undefined
        });
    } catch (error) {
        return handleApiError(error, 'processing bankruptcy');
    }
};
