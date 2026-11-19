import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { handleApiError, requirePlatform } from '#lib/server/api-utils.js';
import { requireVerifiedHost } from '#lib/server/auth/hostAuth.js';
import {
    buildNewGameRecord,
    parseCreateGameBody,
    persistAndNotifyNewGame,
    type CreateGameBody
} from '#lib/server/game/createGame.js';

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const hostAuth = await requireVerifiedHost(request, validPlatform);
        if (!hostAuth.ok) {
            return json({ error: hostAuth.error }, { status: hostAuth.status });
        }

        const body = (await request.json()) as CreateGameBody;
        const parsed = parseCreateGameBody(body);
        if (!parsed.ok) {
            return json({ error: parsed.error }, { status: parsed.status });
        }

        const { game, gameId, claimId } = await buildNewGameRecord(parsed, hostAuth, validPlatform);
        return persistAndNotifyNewGame(validPlatform, game, gameId, claimId);
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
