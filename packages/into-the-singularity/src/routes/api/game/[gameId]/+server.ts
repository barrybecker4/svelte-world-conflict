/**
 * API route for getting a game by ID
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, requirePlatform, validateGameId } from '$lib/server/api-utils';
import { getWinnerCompanyName } from '$lib/server/game/getWinnerCompanyName';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const rawGameId = params.gameId;
        const gameId = validateGameId(rawGameId);
        if (!gameId) {
            const displayId = rawGameId ?? '(empty)';
            return json(
                { error: `Invalid game ID format. Expected game ID starting with 'its-', got: ${displayId}` },
                { status: 400 }
            );
        }

        const storage = GameStorage.create(validPlatform);
        const game = await storage.getGame(gameId);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        const winnerCompanyName = getWinnerCompanyName(game);

        return json({
            gameId: game.gameId,
            status: game.status,
            players: game.players,
            pendingConfiguration: game.pendingConfiguration,
            createdAt: game.createdAt,
            startedAt: game.startedAt,
            completedAt: game.completedAt,
            winnerCompanyId: game.winnerCompanyId,
            winnerCompanyName: winnerCompanyName ?? undefined,
            endReason: game.endReason
        });
    } catch (error) {
        return handleApiError(error, 'getting game', { gameId: params.gameId, platform });
    }
};
