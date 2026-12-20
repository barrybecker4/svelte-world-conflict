/**
 * Create a new Galactopoly game
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import type { Player, PlayerSlot, GameSettings, GameRecord } from '#lib/game/entities/gameTypes.js';
import { createPlayerWithConfig } from '#lib/game/constants/playerConfigs.js';
import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { logger, findDuplicatePlayerName, type PlayerLike } from 'multiplayer-framework/shared';
import { generateGameId } from '#lib/server/api-utils.js';
import { processAiTurns } from '#lib/server/ai/aiTurnProcessingUtils.js';
import type { GalactopolyActionPresentation } from '#lib/game/actions/types.js';
import { recordPlatformPlay } from 'multiplayer-framework/server';

function createPlayer(name: string, slotIndex: number, isAI: boolean = false, difficulty?: 'easy' | 'medium' | 'hard') {
    return createPlayerWithConfig(name, slotIndex, isAI, difficulty);
}

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        if (!platform?.env?.GALACTOPOLY_KV) {
            return json(
                {
                    error: 'GALACTOPOLY_KV is not available. In local dev, run `npm run dev:wrangler` from packages/galactopoly.'
                },
                { status: 500 }
            );
        }

        const body = (await request.json()) as {
            playerName: string;
            playerSlots: PlayerSlot[];
            settings: GameSettings;
        };

        const { playerName, playerSlots, settings } = body;

        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;

        if (!playerName?.trim()) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        if (!playerSlots || playerSlots.length < GALACTOPOLY_CONSTANTS.MIN_PLAYERS) {
            return json(
                { error: `At least ${GALACTOPOLY_CONSTANTS.MIN_PLAYERS} players are required` },
                { status: 400 }
            );
        }

        const gameId = generateGameId();

        // Create players from slots
        const players: Player[] = [];
        let creatorAdded = false;

        for (const slot of playerSlots) {
            if (slot.type === 'Set') {
                const name = !creatorAdded
                    ? playerName.trim()
                    : slot.customName || slot.defaultName || `Player ${slot.slotIndex + 1}`;
                players.push(createPlayer(name, slot.slotIndex, false));
                if (!creatorAdded) {
                    creatorAdded = true;
                }
            } else if (slot.type === 'AI') {
                players.push(
                    createPlayer(
                        slot.name || slot.defaultName || `AI ${slot.slotIndex + 1}`,
                        slot.slotIndex,
                        true,
                        slot.difficulty
                    )
                );
            }
        }

        if (creatorUserId) {
            const human = players.find(p => !p.isAI && p.name === playerName.trim());
            if (human) human.userId = creatorUserId;
        }

        // Validate no duplicate player names in created players
        for (let i = 0; i < players.length; i++) {
            const duplicate = findDuplicatePlayerName(players[i].name, players.slice(0, i) as unknown as PlayerLike[]);
            if (duplicate) {
                return json({ error: `Duplicate player name: "${players[i].name}" is already taken` }, { status: 400 });
            }
        }

        // Determine game status
        const hasOpenSlots = playerSlots.some(slot => slot.type === 'Open');
        const gameStatus = hasOpenSlots ? 'PENDING' : 'ACTIVE';
        const gameType = hasOpenSlots ? 'MULTIPLAYER' : players.some(p => p.isAI) ? 'AI' : 'MULTIPLAYER';

        // Log settings for debugging
        logger.info(
            `[new] Creating game with settings: randomTurnOrder=${settings.randomTurnOrder}, playerSlots.length=${playerSlots.length}`
        );

        // Create game state if active
        let gameState;
        let gameStateObj;
        let openingPresentation: GalactopolyActionPresentation | undefined;
        if (gameStatus === 'ACTIVE') {
            gameStateObj = GalactopolyGameStateFactory.createInitialState(gameId, playerSlots, settings);
            gameState = gameStateObj.toJSON();
        }

        // Create game record
        const gameRecord: GameRecord = {
            gameId,
            status: gameStatus,
            players,
            gameState,
            createdAt: Date.now(),
            lastUpdateAt: Date.now(),
            gameType,
            pendingConfiguration:
                gameStatus === 'PENDING' && playerSlots.length > 0
                    ? {
                          playerSlots,
                          settings
                      }
                    : undefined
        };

        // Save game
        const gameStorage = GameStorage.create(platform);
        void recordPlatformPlay(platform.env?.AUTH_KV, creatorUserId, 'galactopoly', 'started');
        if (gameRecord.status === 'ACTIVE' && gameRecord.gameState) {
            await gameStorage.saveGameStrong(gameRecord);

            // Log turn order for debugging
            if (gameStateObj) {
                logger.info(
                    `[new] Game created. Turn order: ${JSON.stringify(gameStateObj.state.turnOrder)}, currentPlayerSlot: ${gameStateObj.state.currentPlayerSlot}, players: ${gameStateObj.state.players.map(p => `${p.name}(slot${p.slotIndex})`).join(', ')}`
                );
            }

            // If the first player is an AI, process their turn automatically
            if (gameStateObj) {
                const currentPlayer = gameStateObj.getCurrentPlayer();
                if (currentPlayer?.isAI) {
                    logger.info(`[new] First player is AI (slot ${currentPlayer.slotIndex}), processing their turn`);
                    const { gameState: updatedGameState, presentation: aiPresentation } = await processAiTurns(
                        gameStateObj,
                        gameId,
                        gameStorage,
                        '[new]'
                    );

                    // Update game record with the AI turn results
                    const updatedStateJson = updatedGameState.toJSON();
                    logger.info(
                        `[new] After AI turn. Turn order: ${JSON.stringify(updatedStateJson.turnOrder)}, currentPlayerSlot: ${updatedStateJson.currentPlayerSlot}`
                    );
                    gameRecord.gameState = updatedStateJson;
                    gameState = updatedStateJson;
                    gameRecord.lastUpdateAt = Date.now();
                    openingPresentation = aiPresentation;
                    if (aiPresentation) {
                        gameRecord.openingPresentation = aiPresentation;
                    }
                    await gameStorage.saveGameStrong(gameRecord);

                    logger.info(
                        `[new] AI turn processed. Movement replays: ${aiPresentation?.movementReplays?.length || 0}, hasRolled: ${updatedStateJson.hasRolled}`
                    );

                    // Notify clients that the game has started with the updated state (AI turn already processed)
                    const { WebSocketNotifications } = await import('#lib/server/websocket/WebSocketNotifier.js');
                    await WebSocketNotifications.gameStarted(gameId, updatedStateJson);
                }
            }

            // Record game started stats
            try {
                const { GameStatsService } = await import('#lib/server/storage/GameStatsService.js');
                const statsService = GameStatsService.create(platform);
                await statsService.recordGameStarted();
            } catch (error) {
                logger.error('Error recording game started stats:', error);
            }
        } else {
            await gameStorage.saveGame(gameRecord);
        }

        // Notify lobby clients if game has open slots (PENDING status).
        // Must await on Cloudflare Pages — fire-and-forget is dropped after the response.
        if (gameRecord.status === 'PENDING') {
            const { WebSocketNotifications } = await import('#lib/server/websocket/WebSocketNotifier.js');
            try {
                await WebSocketNotifications.lobbyGameCreated(gameRecord);
            } catch (err) {
                logger.warn('Failed to notify lobby of new game:', err);
            }
        }

        // Find creator player
        const creatorPlayer = players.find(p => p.name === playerName.trim() && !p.isAI);

        if (!creatorPlayer) {
            throw new Error('Creator player not found');
        }

        // Verify turnOrder is in the response
        if (gameState && gameStateObj) {
            logger.info(
                `[new] Returning response. Turn order in gameState: ${JSON.stringify(gameState.turnOrder)}, currentPlayerSlot: ${gameState.currentPlayerSlot}`
            );
        }

        return json({
            gameId: gameRecord.gameId,
            roomCode: gameRecord.roomCode,
            player: creatorPlayer,
            playerSlotIndex: creatorPlayer.slotIndex,
            gameState: gameState || null,
            presentation: openingPresentation,
            message: `Game created successfully as ${gameStatus}`
        });
    } catch (error) {
        logger.error('Error creating Galactopoly game:', error);
        return json({ error: error instanceof Error ? error.message : 'Failed to create game' }, { status: 500 });
    }
};
