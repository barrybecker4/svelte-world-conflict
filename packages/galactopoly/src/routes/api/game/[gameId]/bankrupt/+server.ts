/**
 * Bankruptcy endpoint - allows a player to resign from the game
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { validateAndLoadGame, saveGameState, notifyGameUpdate, handleApiError } from '$lib/server/api-utils';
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

        // Save game state
        await saveGameState(game, gameState, gameStorage);

        // Notify via WebSocket
        await notifyGameUpdate(gameId!, game.gameState);

        // Process AI turns if next player is AI
        const { gameState: finalGameState, aiActions } = await processAiTurns(gameState, gameId!, gameStorage, '[bankrupt]');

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
