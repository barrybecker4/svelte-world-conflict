import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import type { SnakeState } from '$lib/game/entities/gameTypes';
import { handleApiError } from '$lib/server/api-utils';
import { requirePlatform } from 'multiplayer-framework/server';

interface CompleteLocalGameRequest {
    gameState?: SnakeState;
}

/** Persist a browser-authoritative (`playMode: local`) match as COMPLETED. */
export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as CompleteLocalGameRequest;
        if (!body.gameState || body.gameState.phase !== 'finished') {
            return json({ error: 'finished gameState required' }, { status: 400 });
        }

        const gameStorage = GameStorage.create(requirePlatform(platform));
        const game = await gameStorage.loadGame(params.gameId, { preferKv: true });

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        if (game.status === 'COMPLETED') {
            return json({ success: true, status: 'COMPLETED' });
        }

        if (game.status !== 'ACTIVE' || game.playMode !== 'local') {
            return json({ error: 'Only local ACTIVE games can complete via this endpoint' }, { status: 400 });
        }

        game.status = 'COMPLETED';
        game.gameState = body.gameState;
        game.players = body.gameState.players;
        game.lastUpdateAt = Date.now();
        game.playMode = 'local';

        await gameStorage.saveGame(game);

        return json({ success: true, status: 'COMPLETED' });
    } catch (error) {
        return handleApiError(error, 'completing local game');
    }
};
