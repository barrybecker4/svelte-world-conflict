import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { resolveQuickPlayLobby } from '#lib/server/handlers/partyLobby.js';

/**
 * Join the newest open lobby with seats, or create a party lobby (max seats, host in seat 0).
 * Does not auto-start — host Start begins play.
 */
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
