/**
 * Start game endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import { processAiTurns } from '#lib/server/ai/aiTurnProcessingUtils.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { broadcastGameSnapshot } from '#lib/server/websocket/gameBroadcast.js';
import { logger } from 'multiplayer-framework/shared';
import { countSeatedPlayers, countUnfilledOpenSlots } from '#lib/server/pendingSlotUtils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { normalizeGameSettings } from '#lib/game/utils/normalizeGameSettings.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        const body = (await request.json().catch(() => ({}))) as { startAnyway?: boolean };
        const startAnyway = body.startAnyway === true;

        const gameStorage = GameStorage.create(requirePlatform(platform));
        const game = await gameStorage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (game.status !== 'PENDING') {
            return json({ error: 'Game is not in PENDING status' }, { status: 400 });
        }

        const expected = game.lastUpdateAt;
        const pendingConfig = game.pendingConfiguration;
        if (!pendingConfig) {
            return json({ error: 'Game configuration not found' }, { status: 400 });
        }

        const playerSlots = pendingConfig.playerSlots ?? [];
        const players = game.players ?? [];
        const seatedPlayerCount = countSeatedPlayers(playerSlots, players);
        const openSlotsRemaining = countUnfilledOpenSlots(playerSlots, players);

        if (seatedPlayerCount < 2) {
            return json({ error: 'At least 2 players are required to start the game' }, { status: 400 });
        }

        if (openSlotsRemaining > 0 && !startAnyway) {
            return json({ error: 'Open slots remain; use startAnyway to force start' }, { status: 400 });
        }

        const gameState = GalactopolyGameStateFactory.createInitialState(
            gameId,
            playerSlots,
            normalizeGameSettings(pendingConfig.settings),
            undefined,
            players
        );

        game.status = 'ACTIVE';
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();

        let openingPresentation;
        const currentPlayer = gameState.getCurrentPlayer();
        if (currentPlayer?.isAI) {
            logger.info(`[start] First player is AI (slot ${currentPlayer.slotIndex}), processing their turn`);
            const { gameState: updatedGameState, presentation } = await processAiTurns(
                gameState,
                gameId,
                gameStorage,
                '[start]',
                platform
            );

            game.gameState = updatedGameState.toJSON();
            game.lastUpdateAt = Date.now();
            openingPresentation = presentation;
            if (presentation) {
                game.openingPresentation = presentation;
            }
        }

        await gameStorage.saveGameStrong(game, expected);
        const { GameStatsService } = await import('#lib/server/storage/GameStatsService.js');
        await GameStatsService.create(requirePlatform(platform)).recordGameStarted();

        await broadcastGameSnapshot(
            gameId,
            game.gameState!,
            openingPresentation ? { presentation: openingPresentation } : undefined
        );
        await WebSocketNotifications.gameStarted(gameId, game.gameState!);
        await WebSocketNotifications.lobbyGameRemoved(gameId);
        await WebSocketNotifications.gameUpdate(gameId, game);

        return json({
            success: true,
            gameState: game.gameState,
            presentation: openingPresentation
        });
    } catch (error) {
        logger.error('Error starting game:', error);
        return json({ error: error instanceof Error ? error.message : 'Failed to start game' }, { status: 500 });
    }
};
