import type { RequestHandler } from './$types';
import { handleApiError } from '#lib/server/api/index.js';
import { createGameFromRequest } from '#lib/server/handlers/createGameHandler.js';
import type { CreateGameRequest } from '#lib/server/gameCreation.js';

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const body = (await request.json()) as CreateGameRequest;
        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        return await createGameFromRequest(body, platform, creatorUserId);
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
