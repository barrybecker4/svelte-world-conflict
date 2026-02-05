import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GameState } from '$lib/game/state/GameState';
import { handleApiError } from '$lib/server/api-utils';
import { processAiTurns } from '$lib/server/ai/AiTurnProcessor';
import { logger } from 'multiplayer-framework/shared';

/**
 * Trigger AI turn processing for a game
 * Called by clients after they've loaded initial state and connected to WebSocket
 */
export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;

        const gameStorage = GameStorage.create(platform!);
        const game = await gameStorage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (game.status !== 'ACTIVE') {
            return json({
                success: true,
                message: 'Game is not active, no processing needed',
                currentPlayerSlot: undefined
            });
        }

        const AI_PROCESSING_LOCK_MS = 30000; // max time for one AI run
        const now = Date.now();
        if (
            game.aiProcessingStartedAt != null &&
            now - game.aiProcessingStartedAt < AI_PROCESSING_LOCK_MS
        ) {
            logger.debug(
                `process-ai rejected: already in progress for game ${gameId} (started ${now - game.aiProcessingStartedAt}ms ago)`
            );
            return json(
                {
                    success: false,
                    message: 'AI turn already in progress',
                    currentPlayerSlot: game.currentPlayerSlot
                },
                { status: 409 }
            );
        }

        game.aiProcessingStartedAt = now;
        await gameStorage.saveGame(game);

        const gameState = new GameState(game.worldConflictState);
        const currentPlayer = gameState.getCurrentPlayer();

        // Only process if current player is AI
        if (!currentPlayer?.isAI) {
            game.aiProcessingStartedAt = undefined;
            await gameStorage.saveGame(game);
            return json({
                success: true,
                message: 'Current player is not AI, no processing needed',
                currentPlayerSlot: gameState.currentPlayerSlot
            });
        }

        logger.debug(`Processing AI turns for game ${gameId}, starting with ${currentPlayer.name}`);

        try {
            // Process AI turns until we reach a human player
            const processedGameState = await processAiTurns(gameState, gameStorage, gameId, platform);

            return json({
                success: true,
                currentPlayerSlot: processedGameState.currentPlayerSlot,
                message: 'AI turns processed successfully'
            });
        } finally {
            const finalGame = await gameStorage.getGame(gameId);
            if (finalGame) {
                finalGame.aiProcessingStartedAt = undefined;
                await gameStorage.saveGame(finalGame);
            }
        }
    } catch (error) {
        const gameStorageForCleanup = GameStorage.create(platform!);
        const finalGame = await gameStorageForCleanup.getGame(gameId);
        if (finalGame) {
            finalGame.aiProcessingStartedAt = undefined;
            await gameStorageForCleanup.saveGame(finalGame);
        }
        return handleApiError(error, `processing AI turns for game ${params.gameId}`);
    }
};
