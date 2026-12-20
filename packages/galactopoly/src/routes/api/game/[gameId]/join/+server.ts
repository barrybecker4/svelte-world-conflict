/**
 * Join a game
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { createPlayerWithConfig } from '#lib/game/constants/playerConfigs.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifier.js';
import { broadcastGameSnapshot } from '#lib/server/websocket/gameBroadcast.js';
import { processAiTurns } from '#lib/server/ai/aiTurnProcessingUtils.js';
import { logger, validatePlayerNameNotDuplicate, notifyLobbyRosterChange } from 'multiplayer-framework/shared';
import { countSeatedPlayers, countUnfilledOpenSlots, findPendingSlot } from '#lib/server/pendingSlotUtils.js';
import { VersionConflictError } from '#lib/server/storage/GameStateStoreClient.js';
import { normalizeGameSettings } from '#lib/game/utils/normalizeGameSettings.js';
import { requirePlatform } from 'multiplayer-framework/server';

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

        const gameStorage = GameStorage.create(requirePlatform(platform));
        const game = await gameStorage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (game.status !== 'PENDING') {
            return json({ error: 'Game is not accepting new players' }, { status: 400 });
        }

        const expected = game.lastUpdateAt;
        const pendingConfig = game.pendingConfiguration;
        if (!Number.isInteger(slotIndex) || slotIndex < 0 || !pendingConfig?.playerSlots) {
            return json({ error: 'Invalid seat' }, { status: 400 });
        }
        const existingPlayer = game.players.find(p => p.slotIndex === slotIndex);
        if (existingPlayer) {
            return json({ error: 'Slot is already taken' }, { status: 409 });
        }

        const slot = findPendingSlot(pendingConfig.playerSlots, slotIndex);
        if (!slot || slot.type !== 'Open') {
            return json({ error: 'Slot is not available for joining' }, { status: 409 });
        }

        const nameValidation = validatePlayerNameNotDuplicate(playerName, game.players as { name: string }[]);
        if (!nameValidation.valid) {
            return json({ error: nameValidation.error }, { status: 400 });
        }

        const player = createPlayerWithConfig(playerName.trim(), slotIndex, false);
        game.players.push(player);
        game.lastUpdateAt = Date.now();

        let shouldStart = false;
        let openingPresentation;
        if (pendingConfig) {
            const openSlotsRemaining = countUnfilledOpenSlots(pendingConfig.playerSlots ?? [], game.players);

            if (openSlotsRemaining === 0 && countSeatedPlayers(pendingConfig.playerSlots, game.players) >= 2) {
                const { GalactopolyGameStateFactory } = await import('#lib/game/state/GalactopolyGameStateFactory.js');
                const gameStateObj = GalactopolyGameStateFactory.createInitialState(
                    gameId,
                    pendingConfig.playerSlots,
                    normalizeGameSettings(pendingConfig.settings),
                    undefined,
                    game.players
                );

                game.status = 'ACTIVE';
                game.gameState = gameStateObj.toJSON();
                game.lastUpdateAt = Date.now();
                shouldStart = true;

                const currentPlayer = gameStateObj.getCurrentPlayer();
                if (currentPlayer?.isAI) {
                    logger.info(`[join] First player is AI (slot ${currentPlayer.slotIndex}), processing their turn`);
                    const { gameState: updatedGameState, presentation } = await processAiTurns(
                        gameStateObj,
                        gameId,
                        gameStorage,
                        '[join]',
                        platform
                    );

                    game.gameState = updatedGameState.toJSON();
                    game.lastUpdateAt = Date.now();
                    openingPresentation = presentation;
                    if (presentation) {
                        game.openingPresentation = presentation;
                    }
                }
            }
        }

        await gameStorage.saveGameStrong(game, expected);

        if (shouldStart) {
            logger.info('All open slots filled - auto-starting game');
            const { GameStatsService } = await import('#lib/server/storage/GameStatsService.js');
            await GameStatsService.create(requirePlatform(platform)).recordGameStarted();
            await broadcastGameSnapshot(
                gameId,
                game.gameState!,
                openingPresentation ? { presentation: openingPresentation } : undefined
            );
            await notifyLobbyRosterChange({
                gameId,
                gameState: game.gameState!,
                started: true,
                gameNotifier: {
                    gameUpdate: () => WebSocketNotifications.gameUpdate(gameId, game),
                    gameStarted: () => WebSocketNotifications.gameStarted(gameId, game.gameState!)
                },
                lobbyNotifier: WebSocketNotifications
            });
        } else {
            await notifyLobbyRosterChange({
                gameId,
                gameState: game,
                started: false,
                gameNotifier: {
                    gameUpdate: () => WebSocketNotifications.gameUpdate(gameId, game),
                    gameStarted: () => WebSocketNotifications.gameStarted(gameId, game.gameState!)
                },
                lobbyNotifier: WebSocketNotifications
            });
        }

        return json({
            success: true,
            gameStarted: shouldStart,
            player: {
                slotIndex: player.slotIndex,
                name: player.name
            },
            presentation: openingPresentation
        });
    } catch (error) {
        if (error instanceof VersionConflictError) {
            return json({ error: 'The roster changed. Please check your seat and try again.' }, { status: 409 });
        }
        logger.error('Error joining Galactopoly game:', error);
        return json({ error: error instanceof Error ? error.message : 'Failed to join game' }, { status: 500 });
    }
};
