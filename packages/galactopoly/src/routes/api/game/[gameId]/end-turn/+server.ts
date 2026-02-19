/**
 * End turn endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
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
        const validation = await validateAndLoadGame(gameId, platform, true, parseInt(body.playerId));
        if ('error' in validation) {
            return validation.error;
        }
        const { gameStorage, game, gameState, playerSlot } = validation;

        if (!TurnManager.canEndTurn(gameState, playerSlot)) {
            const credits = gameState.getPlayerCredits(playerSlot);
            if (credits < 0) {
                return json(
                    { error: 'Cannot end turn with negative credits. You must recover or go bankrupt.' },
                    { status: 400 }
                );
            }
            return json({ error: 'Cannot end turn yet' }, { status: 400 });
        }

        // Check for expired timers and auto-bankrupt before ending turn
        const bankruptedSlots = TurnManager.checkAndAutoBankrupt(
            gameState,
            GALACTOPOLY_CONSTANTS.NEGATIVE_CREDITS_TIMEOUT_MS
        );

        // Create bankruptcy events for auto-bankrupted players
        const bankruptcyEvents = bankruptedSlots
            .map(slot => {
                const bankruptedPlayer = gameState.getPlayerBySlot(slot);
                if (!bankruptedPlayer) {
                    return null;
                }
                return createPlayerEvent(
                    slot,
                    bankruptedPlayer.name,
                    bankruptedPlayer.token,
                    'bankrupt',
                    `${formatPlayerNameForLog(bankruptedPlayer.name, slot)} went bankrupt due to negative credits timeout and was eliminated.`
                );
            })
            .filter((event): event is ReturnType<typeof createPlayerEvent> => event !== null);

        // Check if game should end after auto-bankruptions
        TurnManager.checkAndEndGameIfNeeded(gameState);

        // If game ended after auto-bankruptions, return early
        if (gameState.state.status === 'COMPLETED') {
            await saveGameState(game, gameState, gameStorage, platform);
            await notifyGameUpdate(gameId!, game.gameState, 'bankrupt', bankruptcyEvents);
            return json({
                success: true,
                gameState: game.gameState,
                aiActions: undefined
            });
        }

        // If current player was auto-bankrupted, don't proceed with turn end
        if (bankruptedSlots.includes(playerSlot)) {
            // Save state and notify
            await saveGameState(game, gameState, gameStorage, platform);
            await notifyGameUpdate(gameId!, game.gameState, 'bankrupt', bankruptcyEvents);

            return json(
                { error: 'You were automatically bankrupted due to negative credits timeout' },
                { status: 400 }
            );
        }

        // Clear timer if credits are non-negative
        if (gameState.getPlayerCredits(playerSlot) >= 0) {
            gameState.clearNegativeCreditsTimer(playerSlot);
        }

        // Advance turn
        TurnManager.advanceTurn(gameState);

        // Check if game ended after advancing turn
        if (gameState.state.status === 'COMPLETED') {
            await saveGameState(game, gameState, gameStorage, platform);
            await notifyGameUpdate(gameId!, game.gameState);
            return json({
                success: true,
                gameState: game.gameState,
                aiActions: undefined
            });
        }

        // Save game state
        await saveGameState(game, gameState, gameStorage, platform);

        // Notify via WebSocket
        await notifyGameUpdate(gameId!, game.gameState);

        // Process AI turns if next player is AI
        const { gameState: finalGameState, aiActions } = await processAiTurns(
            gameState,
            gameId!,
            gameStorage,
            '[end-turn]'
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
        return handleApiError(error, 'ending turn', { gameId: params.gameId });
    }
};
