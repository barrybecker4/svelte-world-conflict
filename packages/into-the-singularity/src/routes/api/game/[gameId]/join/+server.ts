import type { RequestHandler } from './$types';
import { handleApiError, parseValidGameIdParam, requirePlatform } from '$lib/server/api-utils';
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
        const parsed = parseValidGameIdParam(params.gameId);
        if (!parsed.ok) {
            return parsed.response;
        }
        const body = (await request.json()) as JoinRequestBody;

        return await handleJoinGame(body, parsed.gameId, validPlatform);
    } catch (error) {
        return handleApiError(error, 'joining game', { gameId: params.gameId, platform });
    }
};
