/**
 * Get game state
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { logger } from 'multiplayer-framework/shared';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        if (!platform?.env?.GALACTOPOLY_KV) {
            return json(
                {
                    error: 'GALACTOPOLY_KV is not available. In local dev, run `npm run dev:wrangler` from packages/galactopoly.'
                },
                { status: 500 }
            );
        }

        const gameStorage = GameStorage.create(platform);
        const kvGame = await gameStorage.getGame(gameId);
        const doGame = await gameStorage.getGameStrong(gameId);

        let game: Awaited<ReturnType<GameStorage['getGame']>> | null = null;
        if (kvGame?.status === 'PENDING') {
            const kvStamp = kvGame.lastUpdateAt ?? kvGame.createdAt ?? 0;
            const doStamp = doGame?.lastUpdateAt ?? doGame?.createdAt ?? 0;
            const doIsActive = doGame?.status === 'ACTIVE' || doGame?.status === 'COMPLETED';
            if (doIsActive && doStamp > kvStamp) {
                game = doGame;
            } else {
                game = kvGame;
            }
        } else {
            game = doGame ?? kvGame;
        }

        if (!game) {
            logger.warn(`[GET /game/${gameId}] Game not found`);
            return json({ error: 'Game not found' }, { status: 404 });
        }

        // For PENDING games, return pending data
        if (game.status === 'PENDING') {
            return json({
                gameId: game.gameId,
                roomCode: game.roomCode,
                hostSlotIndex: game.players.find(p => !p.isAI)?.slotIndex,
                status: game.status,
                players: game.players,
                pendingConfiguration: (game as any).pendingConfiguration,
                createdAt: game.createdAt,
                rematchArrivedSlots: game.rematchArrivedSlots,
                rematchGameId: game.rematchGameId
            });
        }

        // For ACTIVE games, return game state
        if (game.status === 'ACTIVE') {
            if (!game.gameState) {
                logger.error(`[GET /game/${gameId}] ACTIVE game has no gameState!`);
                return json({ error: 'Game state is missing' }, { status: 500 });
            }
            return json({
                gameId: game.gameId,
                status: game.status,
                players: game.players,
                gameState: game.gameState,
                actionSeq: game.gameState.actionSeq ?? 0,
                openingPresentation: game.openingPresentation,
                rematchGameId: game.rematchGameId
            });
        }

        // For COMPLETED games
        if (!game.gameState) {
            logger.error(`[GET /game/${gameId}] COMPLETED game has no gameState!`);
            return json({ error: 'Game state is missing' }, { status: 500 });
        }
        return json({
            gameId: game.gameId,
            status: game.status,
            players: game.players,
            gameState: game.gameState,
            actionSeq: game.gameState.actionSeq ?? 0,
            openingPresentation: game.openingPresentation,
            rematchGameId: game.rematchGameId
        });
    } catch (error) {
        logger.error('Error getting Galactopoly game:', error);
        return json({ error: error instanceof Error ? error.message : 'Failed to get game' }, { status: 500 });
    }
};
