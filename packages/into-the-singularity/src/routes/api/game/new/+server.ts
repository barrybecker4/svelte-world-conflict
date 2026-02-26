/**
 * API route for creating a new game
 */

import type { RequestHandler } from './$types';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import { handleCreateNewGame } from '$lib/server/routes/newGameRouteHandler';
import type { GameConfiguration, PlayerSetup, PlayerSlot } from '$lib/game/types';

type NewGameRequestBody = {
    playerName: string;
    playerSetup: PlayerSetup;
    config: GameConfiguration;
    playerSlots: PlayerSlot[];
};

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const body = (await request.json()) as NewGameRequestBody;
        return await handleCreateNewGame(body, validPlatform);
    } catch (error) {
        return handleApiError(error, 'creating game', { platform });
    }
};
