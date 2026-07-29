import type { RequestHandler } from './$types';
import { handleApiError } from '$lib/server/api-utils';
import { createGameFromRequest } from '$lib/server/handlers/createGameHandler';
import type { CreateGameRequest } from '$lib/server/gameCreation';

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        const body = (await request.json()) as CreateGameRequest;
        return await createGameFromRequest(body, platform);
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
