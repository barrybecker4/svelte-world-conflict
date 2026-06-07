/**
 * Start game endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameStateFactory } from '$lib/game/state/GalactopolyGameStateFactory';
import { processAiTurns } from '$lib/server/ai/aiTurnProcessingUtils';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(platform!);
        // PENDING games are stored in KV, so use getGame() instead of getGameStrong()
        const game = await gameStorage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (game.status !== 'PENDING') {
            return json({ error: 'Game is not in PENDING status' }, { status: 400 });
        }

        const pendingConfig = (game as any).pendingConfiguration;
        if (!pendingConfig) {
            return json({ error: 'Game configuration not found' }, { status: 400 });
        }

        // Remove open slots - filter them out before creating game state
        const activeSlots = pendingConfig.playerSlots.filter((s: any) => s.type !== 'Open');

        // Count seated players: Set slots + AI slots + players who joined open slots
        let seatedPlayerCount = activeSlots.length; // Set and AI slots
        // Add players who joined open slots
        const openSlotIndices = new Set(
            pendingConfig.playerSlots
                .map((s: any, idx: number) => (s.type === 'Open' ? idx : -1))
                .filter((idx: number) => idx !== -1)
        );
        const playersInOpenSlots = (game.players || []).filter((p: any) => openSlotIndices.has(p.slotIndex));
        seatedPlayerCount += playersInOpenSlots.length;

        // Check minimum players requirement
        if (seatedPlayerCount < 2) {
            return json({ error: 'At least 2 players are required to start the game' }, { status: 400 });
        }

        // Create game state with only active slots (no open slots)
        const gameState = GalactopolyGameStateFactory.createInitialState(
            gameId,
            activeSlots,
            pendingConfig.settings || {},
            undefined,
            game.players // Pass existing players (those who joined open slots)
        );

        // Update game record
        game.status = 'ACTIVE';
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();

        // Persist to strongly-consistent DO store (and keep KV as non-authoritative snapshot)
        await gameStorage.saveGameStrong(game);

        // If the first player is an AI, process their turn automatically
        const currentPlayer = gameState.getCurrentPlayer();
        if (currentPlayer?.isAI) {
            logger.info(`[start] First player is AI (slot ${currentPlayer.slotIndex}), processing their turn`);
            const { gameState: updatedGameState } = await processAiTurns(gameState, gameId, gameStorage, '[start]');

            // Update game record with the AI turn results
            game.gameState = updatedGameState.toJSON();
            game.lastUpdateAt = Date.now();
            await gameStorage.saveGameStrong(game);

            // Notify clients that the game has started with the updated state (AI turn already processed)
            // The processAiTurns function already sent notifyAiAction, but we also need notifyGameStarted
            await WebSocketNotifications.notifyGameStarted(gameId, game.gameState);
            await WebSocketNotifications.lobbyGameRemoved(gameId);

            return json({
                success: true,
                gameState: game.gameState
            });
        }

        // Notify clients that the game has started
        await WebSocketNotifications.notifyGameStarted(gameId, game.gameState);
        await WebSocketNotifications.lobbyGameRemoved(gameId);

        return json({
            success: true,
            gameState: game.gameState
        });
    } catch (error) {
        logger.error('Error starting game:', error);
        return json({ error: error instanceof Error ? error.message : 'Failed to start game' }, { status: 500 });
    }
};
