import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GameState } from '#lib/game/state/GameState.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { processAiTurns } from '#lib/server/ai/AiTurnProcessor.js';
import { logger } from 'multiplayer-framework/shared';
import { requirePlatform } from 'multiplayer-framework/server';

/**
 * Trigger AI turn processing for a game
 * Called by clients after they've loaded initial state and connected to WebSocket
 */
export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;

        const gameStorage = GameStorage.create(requirePlatform(platform));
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

        const AI_PROCESSING_LOCK_MS = 30000;
        const now = Date.now();
        if (game.aiProcessingStartedAt != null && now - game.aiProcessingStartedAt < AI_PROCESSING_LOCK_MS) {
            logger.debug(
                `process-ai skipped: already in progress for game ${gameId} (started ${now - game.aiProcessingStartedAt}ms ago)`
            );
            const gameState = new GameState(game.worldConflictState);
            return json({
                success: true,
                message: 'AI turn already in progress',
                currentPlayerSlot: gameState.currentPlayerSlot
            });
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
            const { finalState } = await processAiTurns(gameState, gameStorage, gameId, platform);

            return json({
                success: true,
                currentPlayerSlot: finalState.currentPlayerSlot,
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
        const gameStorageForCleanup = GameStorage.create(requirePlatform(platform));
        const finalGame = await gameStorageForCleanup.getGame(params.gameId);
        if (finalGame) {
            finalGame.aiProcessingStartedAt = undefined;
            await gameStorageForCleanup.saveGame(finalGame);
        }
        return handleApiError(error, `processing AI turns for game ${params.gameId}`);
    }
};
