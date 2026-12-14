import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError } from '#lib/server/api/index.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { resolveQuickPlayLobby } from '#lib/server/handlers/partyLobby.js';

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const body = (await request.json()) as { playerName?: string };
        const playerName = body.playerName?.trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        return await resolveQuickPlayLobby({
            playerName,
            platform: requirePlatform(platform),
            creatorUserId
        });
    } catch (error) {
        return handleApiError(error, 'quick play');
    }
};
