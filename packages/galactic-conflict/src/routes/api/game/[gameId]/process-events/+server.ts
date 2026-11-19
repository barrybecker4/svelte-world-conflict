/**
 * Process simulation events for one active game and return presentation for client animations.
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { processGameEvents } from '#lib/server/processing/EventProcessor.js';
import { handleApiError } from '#lib/server/api-utils.js';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const { gameId } = params;

        if (!platform) {
            return json({ error: 'Platform not available' }, { status: 503 });
        }

        if (!gameId) {
            return json({ error: 'Game ID is required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(platform);
        const result = await processGameEvents(gameId, gameStorage, platform);

        if (!result.processed || !result.gameState) {
            const gameRecord = await gameStorage.loadGame(gameId);
            if (!gameRecord?.gameState) {
                return json({ error: 'Game not found' }, { status: 404 });
            }

            return json({
                processed: false,
                gameState: gameRecord.gameState,
                actionSeq: gameRecord.gameState.actionSeq ?? 0
            });
        }

        return json({
            processed: true,
            gameState: result.gameState,
            actionSeq: result.actionSeq ?? result.gameState.actionSeq ?? 0,
            presentation: result.presentation
        });
    } catch (error) {
        return handleApiError(error, 'processing game events', { platform });
    }
};
