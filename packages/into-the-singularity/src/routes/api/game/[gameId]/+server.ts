import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, parseValidGameIdParam, requirePlatform } from '$lib/server/api-utils';
import { getWinnerCompanyName } from '$lib/server/game/lifecycle/getWinnerCompanyName';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const parsed = parseValidGameIdParam(params.gameId);
        if (!parsed.ok) {
            return parsed.response;
        }
        const { gameId } = parsed;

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
