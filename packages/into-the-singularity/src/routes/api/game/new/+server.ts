/**
 * API route for creating a new game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { generateGameId, generatePlayerId, validateGameConfig, validatePlayerSetup, handleApiError } from '$lib/server/api-utils';
import { createInitialGameState, createInitialGameStateFromSlots } from '$lib/game/gameStateFactory';
import { startGameLoop } from '$lib/server/game/GameLoopService';
import type { GameConfiguration, PlayerSetup, GameRecord, PlayerRecord, PlayerSlot, PendingGameConfiguration } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';
import { DEFAULT_MIN_PLAYERS } from '$lib/game/constants';

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        if (!platform) {
            return json({ error: 'Platform not available' }, { status: 500 });
        }

        const body = await request.json() as {
            playerName: string;
            playerSetup: PlayerSetup;
            config: GameConfiguration;
            playerSlots: PlayerSlot[];
        };

        const { playerName, playerSetup, config, playerSlots } = body;

        // Validate inputs
        if (!playerName?.trim()) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        if (!playerSlots || playerSlots.length < DEFAULT_MIN_PLAYERS) {
            return json({ error: `At least ${DEFAULT_MIN_PLAYERS} players are required` }, { status: 400 });
        }

        const configValidation = validateGameConfig(config);
        if (!configValidation.valid) {
            return json({ error: configValidation.error }, { status: 400 });
        }

        const setupValidation = validatePlayerSetup(playerSetup);
        if (!setupValidation.valid) {
            return json({ error: setupValidation.error }, { status: 400 });
        }

        // Generate IDs
        const gameId = generateGameId();
        const playerId = generatePlayerId();

        // Determine game status based on open slots
        const hasOpenSlots = playerSlots.some(slot => slot.type === 'Open');
        const gameStatus = hasOpenSlots ? 'PENDING' : 'ACTIVE';
        const gameType = hasOpenSlots ? 'MULTIPLAYER' : (playerSlots.some(s => s.type === 'AI') ? 'AI' : 'MULTIPLAYER');

        // Create players from slots
        const players: PlayerRecord[] = [];
        let creatorAdded = false;

        for (const slot of playerSlots) {
            if (slot.type === 'Set') {
                const name = !creatorAdded ? playerName.trim() : (slot.name || `Player ${slot.slotIndex + 1}`);
                players.push({
                    playerId: !creatorAdded ? playerId : generatePlayerId(),
                    name,
                    isAI: false,
                    joinedAt: Date.now(),
                    slotIndex: slot.slotIndex
                });
                if (!creatorAdded) {
                    creatorAdded = true;
                }
            } else if (slot.type === 'AI') {
                players.push({
                    playerId: generatePlayerId(),
                    name: slot.name || `AI ${slot.slotIndex + 1}`,
                    isAI: true,
                    joinedAt: Date.now(),
                    slotIndex: slot.slotIndex
                });
            }
        }

        // Create game state only if game is ACTIVE (no open slots)
        let gameState = null;
        
        // Store player setups for all players
        const playerSetups = new Map<number, PlayerSetup>();
        playerSetups.set(0, playerSetup); // Creator is always slot 0
        
        if (gameStatus === 'ACTIVE') {
            // If there are multiple players (including AI), use createInitialGameStateFromSlots
            // to create companies for all players
            if (players.length > 1) {
                // Create setups for AI players if needed
                for (const player of players) {
                    if (player.slotIndex !== undefined && !playerSetups.has(player.slotIndex)) {
                        if (player.isAI) {
                            const aiSlot = playerSlots.find(s => s.slotIndex === player.slotIndex && s.type === 'AI');
                            playerSetups.set(player.slotIndex, {
                                companyName: player.name || aiSlot?.name || `AI Company ${player.slotIndex + 1}`,
                                industry: 'ai_ml',
                                location: 'san_francisco',
                                startingTier: 'seed'
                            });
                        }
                    }
                }
                
                // Create game state with all players (including AI)
                gameState = createInitialGameStateFromSlots(
                    config,
                    playerSlots.filter(s => s.type !== 'Open'), // Only active slots
                    players,
                    playerSetups
                );
            } else {
                // Single player game - use simple initializer
                gameState = createInitialGameState(config, playerSetup, playerId);
            }
        }

        // Create pending configuration
        const pendingConfiguration: PendingGameConfiguration = {
            playerSlots,
            settings: config
        };

        // Create game record
        const gameRecord: GameRecord = {
            gameId,
            status: gameStatus,
            players,
            gameState,
            createdAt: Date.now(),
            lastUpdated: Date.now(),
            pendingConfiguration: gameStatus === 'PENDING' ? pendingConfiguration : undefined,
            gameType,
            playerSetups: gameStatus === 'PENDING' ? playerSetups : undefined
        };

        // Save game
        const storage = GameStorage.create(platform);
        await storage.saveGame(gameRecord);

        // Start game loop if game is active
        if (gameRecord.status === 'ACTIVE' && gameState) {
            try {
                await startGameLoop(gameId, storage);
            } catch (error) {
                logger.error(`Failed to start game loop for ${gameId}:`, error);
                // Don't fail the request if loop start fails
            }
        }

        logger.info(`Created game ${gameId} with player ${playerId}, status: ${gameStatus}`);

        return json({
            gameId,
            playerId,
            status: gameRecord.status,
            playerSlotIndex: 0,
            gameState: gameState ? serializeGameStateForResponse(gameState) : null,
            pendingConfiguration: gameStatus === 'PENDING' ? pendingConfiguration : undefined
        });
    } catch (error) {
        return handleApiError(error, 'creating game', { platform });
    }
};

/**
 * Serialize game state for JSON response
 */
function serializeGameStateForResponse(gameState: any): any {
    return {
        ...gameState,
        companies: Object.fromEntries(gameState.companies),
        proposals: Object.fromEntries(gameState.proposals || new Map()),
        currentDate: gameState.currentDate instanceof Date
            ? gameState.currentDate.toISOString()
            : gameState.currentDate,
        timeControl: {
            baseRate: gameState.timeControl.baseRate,
            playerVotes: Object.fromEntries(gameState.timeControl.playerVotes || new Map()),
            actualRate: gameState.timeControl.calculateActualRate()
        }
    };
}
