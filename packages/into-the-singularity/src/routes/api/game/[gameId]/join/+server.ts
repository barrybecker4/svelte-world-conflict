/**
 * API route for joining an existing game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { generatePlayerId, validatePlayerSetup, handleApiError } from '$lib/server/api-utils';
import { createCompany } from '$lib/game/companyInit';
import { startGameLoop } from '$lib/server/game/GameLoopService';
import type { PlayerSetup, GameRecord, PlayerRecord } from '$lib/game/types';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { logger } from 'multiplayer-framework/shared';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        if (!platform) {
            return json({ error: 'Platform not available' }, { status: 500 });
        }

        const { gameId } = params;
        const body = await request.json() as {
            playerName: string;
            playerSetup: PlayerSetup;
        };

        const { playerName, playerSetup } = body;

        // Validate inputs
        if (!playerName?.trim()) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const setupValidation = validatePlayerSetup(playerSetup);
        if (!setupValidation.valid) {
            return json({ error: setupValidation.error }, { status: 400 });
        }

        // Get game
        const storage = GameStorage.create(platform);
        const game = await storage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (game.status !== 'PENDING') {
            return json({ error: 'Game is not accepting new players' }, { status: 400 });
        }

        if (!game.gameState) {
            return json({ error: 'Game state not initialized' }, { status: 500 });
        }

        // Check if game is full
        if (game.players.length >= game.gameState.config.maxPlayers) {
            return json({ error: 'Game is full' }, { status: 400 });
        }

        // Generate player ID and create company
        const playerId = generatePlayerId();
        const company = createCompany(playerSetup, game.gameState.config, playerId);

        // Add company to game state
        game.gameState.companies.set(company.id, company);

        // Set initial time vote
        game.gameState.timeControl.setPlayerVote(playerId, game.gameState.config.baseTimeRate);

        // Create player record
        const player: PlayerRecord = {
            playerId,
            companyId: company.id,
            name: playerName.trim(),
            isAI: false,
            joinedAt: Date.now()
        };

        // Add player to game
        game.players.push(player);

        // Check if game should start
        const shouldStart = game.players.length >= game.gameState.config.maxPlayers;
        if (shouldStart) {
            game.status = 'ACTIVE';
            game.startedAt = Date.now();
        }

        // Save game
        await storage.saveGame(game);

        // Start game loop if game just became active
        if (shouldStart) {
            try {
                await startGameLoop(gameId, storage);
            } catch (error) {
                logger.error(`Failed to start game loop for ${gameId}:`, error);
                // Don't fail the request if loop start fails
            }
        }

        // Notify clients
        await WebSocketNotifications.playerJoined(gameId, game);
        if (shouldStart) {
            await WebSocketNotifications.gameStarted(gameId, game);
        }

        logger.info(`Player ${playerId} joined game ${gameId}`);

        return json({
            gameId,
            playerId,
            companyId: company.id,
            status: game.status,
            gameState: serializeGameStateForResponse(game.gameState)
        });
    } catch (error) {
        return handleApiError(error, 'joining game', { gameId: params.gameId, platform });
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

