/**
 * API route for joining an existing game
 */

import type { RequestHandler } from './$types';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import { handleJoinGame } from '$lib/server/routes/joinHandler';
import type { PlayerSetup } from '$lib/game/types';

type JoinRequestBody = {
    playerName: string;
    playerSetup: PlayerSetup;
    slotIndex?: number;
};

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const gameId = params.gameId;
        const body = (await request.json()) as JoinRequestBody;

        return await handleJoinGame(body, gameId, validPlatform);
    } catch (error) {
        return handleApiError(error, 'joining game', { gameId: params.gameId, platform });
    }
};
