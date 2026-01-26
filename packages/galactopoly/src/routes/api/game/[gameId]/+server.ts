/**
 * Get game state
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { logger } from 'multiplayer-framework/shared';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        if (!platform?.env?.GALACTOPOLY_KV) {
            return json(
                { error: 'GALACTOPOLY_KV is not available. In local dev, run `npm run dev:wrangler` from packages/galactopoly.' },
                { status: 500 }
            );
        }

        const gameStorage = GameStorage.create(platform);
        // Try DO first (for ACTIVE/COMPLETED games), then KV (for PENDING games)
        // Retry once if game not found (handles race condition where game was just created)
        let game = await gameStorage.getGameStrong(gameId);
        if (!game) {
            game = await gameStorage.getGame(gameId);
        }
        
        // If still not found and this might be a newly created game, retry DO once more
        if (!game) {
            logger.warn(`[GET /game/${gameId}] Game not found, retrying DO after delay...`);
            await new Promise(resolve => setTimeout(resolve, 200)); // Small delay for DO consistency
            game = await gameStorage.getGameStrong(gameId);
            if (!game) {
                game = await gameStorage.getGame(gameId);
            }
        }

        if (!game) {
            logger.warn(`[GET /game/${gameId}] Game not found in DO or KV after retry`);
            return json({ error: 'Game not found' }, { status: 404 });
        }

        logger.info(`[GET /game/${gameId}] Found game: status=${game.status}, hasGameState=${!!game.gameState}`);

        // For PENDING games, return pending data
        if (game.status === 'PENDING') {
            return json({
                gameId: game.gameId,
                status: game.status,
                players: game.players,
                pendingConfiguration: (game as any).pendingConfiguration,
                createdAt: game.createdAt
            });
        }

        // For ACTIVE games, return game state
        if (game.status === 'ACTIVE') {
            if (!game.gameState) {
                logger.error(`[GET /game/${gameId}] ACTIVE game has no gameState!`);
                return json(
                    { error: 'Game state is missing' },
                    { status: 500 }
                );
            }
            return json({
                gameId: game.gameId,
                status: game.status,
                gameState: game.gameState
            });
        }

        // For COMPLETED games
        return json({
            gameId: game.gameId,
            status: game.status,
            gameState: game.gameState || null
        });
    } catch (error) {
        logger.error('Error getting Galactopoly game:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to get game' },
            { status: 500 }
        );
    }
};

