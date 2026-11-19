import type { RequestHandler } from './$types';
import { handleApiError, requirePlatform } from '#lib/server/api-utils.js';
import { handleCreateNewGame } from '#lib/server/routes/newGameRouteHandler.js';
import type { GameConfiguration, PlayerSetup, PlayerSlot } from '#lib/game/types.js';

type NewGameRequestBody = {
    playerName: string;
    playerSetup: PlayerSetup;
    config: GameConfiguration;
    playerSlots: PlayerSlot[];
};

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const body = (await request.json()) as NewGameRequestBody;
        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        return await handleCreateNewGame(body, validPlatform, creatorUserId);
    } catch (error) {
        return handleApiError(error, 'creating game', { platform });
    }
};
