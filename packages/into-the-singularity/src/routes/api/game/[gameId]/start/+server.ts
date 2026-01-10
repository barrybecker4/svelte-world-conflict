/**
 * API endpoint to start a pending game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { createInitialGameStateFromSlots } from '$lib/game/gameStateFactory';
import { startGameLoop } from '$lib/server/game/GameLoopService';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { logger } from 'multiplayer-framework/shared';
import type { PlayerSetup } from '$lib/game/types';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;
        
        // Validate gameId format
        if (!gameId || !gameId.startsWith('its-')) {
            return json({ error: `Invalid game ID format: ${gameId}` }, { status: 400 });
        }
        
        logger.info(`[Start Game] Attempting to start game ${gameId}`);
        const gameStorage = GameStorage.create(platform!);
        
        // Reload game fresh from storage to avoid stale data
        const game = await gameStorage.getGame(gameId);

        if (!game) {
            logger.error(`[Start Game] Game ${gameId} not found`);
            return json({ error: 'Game not found' }, { status: 404 });
        }

        logger.info(`[Start Game] Game ${gameId} - status: ${game.status}, has pendingConfig: ${!!game.pendingConfiguration}, players: ${game.players?.length || 0}, playerSlots: ${game.pendingConfiguration?.playerSlots?.length || 0}`);

        if (game.status !== 'PENDING') {
            logger.error(`[Start Game] Game ${gameId} is not in PENDING status, current status: ${game.status}, gameState exists: ${!!game.gameState}`);
            // If game is already ACTIVE, check if gameState is properly initialized
            if (game.status === 'ACTIVE') {
                // If gameState exists and has companies, game is properly started
                const companies = game.gameState?.companies;
                const hasCompanies = companies && (
                    companies instanceof Map ? companies.size > 0 : 
                    typeof companies === 'object' ? Object.keys(companies).length > 0 : 
                    false
                );
                
                if (hasCompanies) {
                    logger.info(`[Start Game] Game ${gameId} already ACTIVE with valid gameState, returning success`);
                    return json({
                        success: true,
                        gameId,
                        status: 'ACTIVE',
                        message: 'Game already started'
                    });
                } else {
                    // Game is ACTIVE but gameState is missing or invalid
                    // Check if we can reinitialize (need pendingConfiguration)
                    if (!game.pendingConfiguration) {
                        logger.error(`[Start Game] Game ${gameId} is ACTIVE but gameState is invalid and no pendingConfiguration exists - cannot recover`);
                        return json({ 
                            error: 'Game is in an invalid state. Please create a new game.',
                            status: 'ACTIVE',
                            gameStateInvalid: true
                        }, { status: 500 });
                    }
                    // Fall through to reinitialize the game state
                    logger.warn(`[Start Game] Game ${gameId} is ACTIVE but gameState is missing or invalid, reinitializing...`);
                }
            } else {
                return json({ error: `Game is not in PENDING status (current: ${game.status})` }, { status: 400 });
            }
        }

        if (!game.pendingConfiguration) {
            return json({ error: 'Game configuration not found' }, { status: 400 });
        }

        // Filter out unfilled Open slots - keep Set, AI, and convert filled Open slots to Set
        const activeSlots = game.pendingConfiguration.playerSlots
            .filter(s => s.type !== 'Open' || game.players.some(p => p.slotIndex === s.slotIndex))
            .map(s => {
                // Convert filled Open slots to Set type for game state creation
                if (s.type === 'Open' && game.players.some(p => p.slotIndex === s.slotIndex)) {
                    const player = game.players.find(p => p.slotIndex === s.slotIndex);
                    return {
                        ...s,
                        type: 'Set' as const,
                        name: player?.name || s.name
                    };
                }
                return s;
            });
        
        // Count seated players (all active slots)
        const seatedPlayerCount = activeSlots.length;
        
        // Check minimum players requirement
        if (seatedPlayerCount < 2) {
            return json({ error: 'At least 2 players are required to start the game' }, { status: 400 });
        }

        // Get player setups from game record (stored when players joined)
        const playerSetups = game.playerSetups || new Map<number, PlayerSetup>();
        
        // Ensure we have setups for all players (fallback to defaults if missing)
        for (const player of game.players) {
            if (player.slotIndex !== undefined && !playerSetups.has(player.slotIndex)) {
                // For AI players, find the slot to get the name
                let companyName = player.name;
                if (player.isAI) {
                    const aiSlot = activeSlots.find(s => s.slotIndex === player.slotIndex && s.type === 'AI');
                    companyName = aiSlot?.name || player.name || `AI Company ${player.slotIndex + 1}`;
                }
                
                // Fallback to defaults if setup not stored
                playerSetups.set(player.slotIndex, {
                    companyName,
                    industry: 'ai_ml',
                    location: 'san_francisco',
                    startingTier: 'seed'
                });
            }
        }

        // Create game state with only active slots (no unfilled open slots)
        const gameState = createInitialGameStateFromSlots(
            game.pendingConfiguration.settings,
            activeSlots,
            game.players,
            playerSetups
        );

        // Update game record
        game.status = 'ACTIVE';
        game.gameState = gameState;
        game.startedAt = Date.now();
        delete game.pendingConfiguration;

        // Save game
        await gameStorage.saveGame(game);

        // Start game loop
        try {
            await startGameLoop(gameId, gameStorage);
        } catch (error) {
            logger.error(`Failed to start game loop for ${gameId}:`, error);
            // Don't fail the request if loop start fails
        }

        // Notify clients
        await WebSocketNotifications.gameStarted(gameId, game);

        logger.info(`Game ${gameId} started with ${seatedPlayerCount} players`);

        return json({
            success: true,
            gameId,
            status: 'ACTIVE'
        });
    } catch (error) {
        logger.error('Error starting game:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to start game' },
            { status: 500 }
        );
    }
};
