/**
 * API endpoint to start a pending game
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { activatePendingGame, handleApiError, notifyPendingTransition } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;
        const gameStorage = GameStorage.create(requirePlatform(platform));
        const gameRecord = await gameStorage.loadGame(gameId);

        if (!gameRecord) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (gameRecord.status !== 'PENDING') {
            return json({ error: 'Game is already started or completed' }, { status: 400 });
        }

        if (!gameRecord.pendingConfiguration) {
            return json({ error: 'Game configuration not found' }, { status: 400 });
        }
        if (gameRecord.players.length < 2) {
            return json({ error: 'At least two seated players are required' }, { status: 400 });
        }

        const expected = gameRecord.lastUpdateAt;
        activatePendingGame(gameRecord);
        await gameStorage.saveGame(gameRecord, expected);
        await notifyPendingTransition(gameRecord);

        return json({
            success: true,
            gameId,
            status: 'ACTIVE',
            gameState: gameRecord.gameState,
            message: 'Game started successfully'
        });
    } catch (error) {
        return handleApiError(error, 'starting game', { platform });
    }
};
