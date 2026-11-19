import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { checkpointLocalGame } from '#lib/server/handlers/checkpointLocalGame.js';

interface CheckpointLocalGameRequest {
    gameState?: WarfrontState;
}

/** Persist mid-match progress for a browser-authoritative (`playMode: local`) match. */
export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as CheckpointLocalGameRequest;
        const gameStorage = GameStorage.create(requirePlatform(platform));
        const result = await checkpointLocalGame(params.gameId, body.gameState, gameStorage);

        if (result.kind === 'bad_request') {
            return json({ error: result.error }, { status: 400 });
        }
        if (result.kind === 'not_found') {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        return json({ success: true, status: result.status, saved: result.saved });
    } catch (error) {
        return handleApiError(error, 'checkpointing local game');
    }
};
