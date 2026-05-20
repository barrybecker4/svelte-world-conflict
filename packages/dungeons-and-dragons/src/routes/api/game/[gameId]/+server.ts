import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { filterGameRecordForSlot } from '$lib/game/chat/chatVisibility';
import { ensureGameParty } from '$lib/game/party/partyMigration';
import { repairUntrackedSpellSlotUsage } from '$lib/game/bookkeeping/spellSlotBookkeeping';
import { bumpLastUpdateAt } from '$lib/game/gameVersion';
import { pruneStaleConnections } from '$lib/game/player/slotClaims';

export const GET: RequestHandler = async ({ params, platform, url }) => {
    try {
        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });

        ensureGameParty(game);
        let dirty = repairUntrackedSpellSlotUsage(game.dnd.sheets, game.dnd.chatTail);
        if (pruneStaleConnections(game)) dirty = true;
        if (dirty) await storage.saveGame(game, bumpLastUpdateAt(game));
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
