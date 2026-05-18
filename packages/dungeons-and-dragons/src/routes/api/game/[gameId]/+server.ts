import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { filterGameRecordForSlot } from '$lib/game/chatVisibility';
import { ensureGameParty } from '$lib/game/partyMigration';

export const GET: RequestHandler = async ({ params, platform, url }) => {
    try {
        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });

        ensureGameParty(game);
        const forSlotRaw = url.searchParams.get('forSlot');
        const forSlot =
            forSlotRaw != null && forSlotRaw !== '' ? parseInt(forSlotRaw, 10) : undefined;
        const payload =
            forSlot != null && !Number.isNaN(forSlot)
                ? filterGameRecordForSlot(game, forSlot)
                : game;

        return json(
            { game: payload },
            { headers: { 'Cache-Control': 'no-store' } }
        );
    } catch (error) {
        return handleApiError(error, 'loading game');
    }
};
