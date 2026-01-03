/**
 * API route for creating a new game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { generateGameId, generatePlayerId, validateGameConfig, validatePlayerSetup, handleApiError } from '$lib/server/api-utils';
import { createInitialGameState } from '$lib/game/gameStateFactory';
import { startGameLoop } from '$lib/server/game/GameLoopService';
import type { GameConfiguration, PlayerSetup, GameRecord, PlayerRecord } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        if (!platform) {
            return json({ error: 'Platform not available' }, { status: 500 });
        }

        const body = await request.json() as {
            playerName: string;
            playerSetup: PlayerSetup;
            config: GameConfiguration;
        };

        const { playerName, playerSetup, config } = body;

        // Validate inputs
        if (!playerName?.trim()) {
            return json({ error: 'Player name is required' }, { status: 400 });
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

        // Create initial game state with first player
        const gameState = createInitialGameState(config, playerSetup, playerId);

        // Create player record
        const player: PlayerRecord = {
            playerId,
            companyId: Array.from(gameState.companies.values())[0].id,
            name: playerName.trim(),
            isAI: false,
            joinedAt: Date.now()
        };

        // Create game record
        const gameRecord: GameRecord = {
            gameId,
            status: gameState.companies.size >= config.maxPlayers ? 'ACTIVE' : 'PENDING',
            players: [player],
            gameState,
            createdAt: Date.now(),
            lastUpdated: Date.now()
        };

        // Save game
        const storage = GameStorage.create(platform);
        await storage.saveGame(gameRecord);

        // Start game loop if game is active
        if (gameRecord.status === 'ACTIVE') {
            try {
                await startGameLoop(gameId, storage);
            } catch (error) {
                logger.error(`Failed to start game loop for ${gameId}:`, error);
                // Don't fail the request if loop start fails
            }
        }

        logger.info(`Created game ${gameId} with player ${playerId}`);

        return json({
            gameId,
            playerId,
            status: gameRecord.status,
            gameState: serializeGameStateForResponse(gameState)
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

