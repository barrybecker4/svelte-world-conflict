import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { completeLocalGame } from '#lib/server/handlers/completeLocalGame.js';

interface CompleteLocalGameRequest {
    gameState?: TankBattleState;
}

/** Persist a browser-authoritative (`playMode: local`) match as COMPLETED. */
export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as CompleteLocalGameRequest;
        const gameStorage = GameStorage.create(requirePlatform(platform));
        const result = await completeLocalGame(params.gameId, body.gameState, gameStorage);

        if (result.kind === 'bad_request') {
            return json({ error: result.error }, { status: 400 });
        }
        if (result.kind === 'not_found') {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        return json({ success: true, status: result.status });
    } catch (error) {
        return handleApiError(error, 'completing local game');
    }
};
