/**
 * Join a game
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { createPlayerWithConfig } from '$lib/game/constants/playerConfigs';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { processAiTurns } from '$lib/server/ai/aiTurnProcessingUtils';
import { logger, validatePlayerNameNotDuplicate } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as {
            playerName: string;
            slotIndex: number;
        };

        const { playerName, slotIndex } = body;

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        if (!playerName?.trim()) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(platform!);
        // PENDING games are stored in KV, so use getGame() instead of getGameStrong()
        const game = await gameStorage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (game.status !== 'PENDING') {
            return json({ error: 'Game is not accepting new players' }, { status: 400 });
        }

        // Check if slot is available
        const existingPlayer = game.players.find(p => p.slotIndex === slotIndex);
        if (existingPlayer) {
            return json({ error: 'Slot is already taken' }, { status: 400 });
        }

        // Validate that the slot is actually an Open slot
        const pendingConfig = (game as any).pendingConfiguration;
        if (pendingConfig?.playerSlots) {
            const slot = pendingConfig.playerSlots[slotIndex];
            if (!slot) {
                return json({ error: 'Slot not found in game configuration' }, { status: 400 });
            }
            if (slot.type !== 'Open') {
                return json({ error: 'Slot is not available for joining' }, { status: 400 });
            }
        }

        // Check for duplicate player name
        const nameValidation = validatePlayerNameNotDuplicate(playerName, game.players);
        if (!nameValidation.valid) {
            return json({ error: nameValidation.error }, { status: 400 });
        }

        // Create player
        const player = createPlayerWithConfig(playerName.trim(), slotIndex, false);
        game.players.push(player);
        game.lastUpdateAt = Date.now();

        // Check if game should start - all open slots are now filled
        let shouldStart = false;
        if (pendingConfig) {
            const openSlots =
                pendingConfig.playerSlots?.filter((s: any, idx: number) => {
                    if (s.type !== 'Open') return false;
                    // Check if this open slot is still available (not taken by a player)
                    return !game.players.some((p: any) => p.slotIndex === idx);
                }) || [];

            if (openSlots.length === 0) {
                // All open slots filled, start game
                const { GalactopolyGameStateFactory } = await import('$lib/game/state/GalactopolyGameStateFactory');
                const gameStateObj = GalactopolyGameStateFactory.createInitialState(
                    gameId,
                    pendingConfig.playerSlots,
                    pendingConfig.settings || {},
                    undefined,
                    game.players // Pass existing players including the newly joined one
                );

                game.status = 'ACTIVE';
                game.gameState = gameStateObj.toJSON();
                game.lastUpdateAt = Date.now();
                shouldStart = true;

                // If the first player is an AI, process their turn automatically
                const currentPlayer = gameStateObj.getCurrentPlayer();
                if (currentPlayer?.isAI) {
                    logger.info(`[join] First player is AI (slot ${currentPlayer.slotIndex}), processing their turn`);
                    const { gameState: updatedGameState } = await processAiTurns(
                        gameStateObj,
                        gameId,
                        gameStorage,
                        '[join]'
                    );

                    // Update game record with the AI turn results
                    const updatedStateJson = updatedGameState.toJSON();
                    game.gameState = updatedStateJson;
                    game.lastUpdateAt = Date.now();
                    await gameStorage.saveGameStrong(game);

                    logger.info(
                        `[join] AI turn processed. Movement replays: ${updatedStateJson.recentMovementReplays?.length || 0}, hasRolled: ${updatedStateJson.hasRolled}, currentPlayerSlot: ${updatedStateJson.currentPlayerSlot}`
                    );
                }
            }
        }

        if (game.status === 'ACTIVE' && game.gameState) {
            await gameStorage.saveGameStrong(game);
        } else {
            await gameStorage.saveGame(game);
        }

        // Send WebSocket notifications
        // Always notify when a player joins (even if game doesn't start)
        // Send both playerJoined and gameUpdate to ensure waiting rooms get the update
        await WebSocketNotifications.notifyPlayerJoined(gameId, game);
        // Also send gameUpdate for pending games so waiting rooms can refresh
        if (!shouldStart) {
            await WebSocketNotifications.notifyGameUpdate(gameId, game, 'playerJoined');
        }

        if (shouldStart) {
            logger.info('All open slots filled - auto-starting game');
            // Notify clients that the game has started
            // If AI turn was processed, the state already includes the AI's actions
            await WebSocketNotifications.notifyGameStarted(gameId, game.gameState);
            await WebSocketNotifications.lobbyGameRemoved(gameId);
        } else {
            await WebSocketNotifications.lobbyGameUpdated(game);
        }

        return json({
            success: true,
            player: {
                slotIndex: player.slotIndex,
                name: player.name
            }
        });
    } catch (error) {
        logger.error('Error joining Galactopoly game:', error);
        return json({ error: error instanceof Error ? error.message : 'Failed to join game' }, { status: 500 });
    }
};
