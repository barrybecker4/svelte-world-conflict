/**
 * Start game endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameStateFactory } from '$lib/game/state/GalactopolyGameStateFactory';
import { processAiTurns } from '$lib/server/ai/aiTurnProcessingUtils';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { broadcastGameSnapshot } from '$lib/server/websocket/gameBroadcast';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(platform!);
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

        const activeSlots = pendingConfig.playerSlots.filter((s: any) => s.type !== 'Open');

        let seatedPlayerCount = activeSlots.length;
        const openSlotIndices = new Set(
            pendingConfig.playerSlots
                .map((s: any, idx: number) => (s.type === 'Open' ? idx : -1))
                .filter((idx: number) => idx !== -1)
        );
        const playersInOpenSlots = (game.players || []).filter((p: any) => openSlotIndices.has(p.slotIndex));
        seatedPlayerCount += playersInOpenSlots.length;

        if (seatedPlayerCount < 2) {
            return json({ error: 'At least 2 players are required to start the game' }, { status: 400 });
        }

        const gameState = GalactopolyGameStateFactory.createInitialState(
            gameId,
            activeSlots,
            pendingConfig.settings || {},
            undefined,
            game.players
        );

        game.status = 'ACTIVE';
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();

        await gameStorage.saveGameStrong(game);

        const currentPlayer = gameState.getCurrentPlayer();
        if (currentPlayer?.isAI) {
            logger.info(`[start] First player is AI (slot ${currentPlayer.slotIndex}), processing their turn`);
            const { gameState: updatedGameState } = await processAiTurns(
                gameState,
                gameId,
                gameStorage,
                '[start]',
                platform
            );

            game.gameState = updatedGameState.toJSON();
            game.lastUpdateAt = Date.now();
            await gameStorage.saveGameStrong(game);
        }

        await broadcastGameSnapshot(gameId, game.gameState!);
        await WebSocketNotifications.gameStarted(gameId, game.gameState!);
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
