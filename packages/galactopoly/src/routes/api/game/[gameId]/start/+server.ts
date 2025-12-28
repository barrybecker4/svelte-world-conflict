/**
 * Start game endpoint
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GalactopolyGameStateFactory } from '$lib/game/state/GalactopolyGameStateFactory';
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

        // Fill open slots with AI if needed
        const activeSlots = pendingConfig.playerSlots.filter((s: any) => s.type !== 'Open');
        const openSlots = pendingConfig.playerSlots.filter((s: any) => s.type === 'Open');
        
        // For now, just start with the active players
        // TODO: Fill open slots with AI or mark as disabled

        // Create game state
        const gameState = GalactopolyGameStateFactory.createInitialState(
            gameId,
            pendingConfig.playerSlots,
            pendingConfig.settings || {}
        );

        // Update game record
        game.status = 'ACTIVE';
        game.gameState = gameState.toJSON();
        game.lastUpdateAt = Date.now();

        await gameStorage.saveGame(game);

        return json({
            success: true,
            gameState: game.gameState
        });
    } catch (error) {
        logger.error('Error starting game:', error);
        return json(
            { error: error instanceof Error ? error.message : 'Failed to start game' },
            { status: 500 }
        );
    }
};

