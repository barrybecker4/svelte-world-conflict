import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loadGame, saveGame } from '#lib/server/storage/GameStorage.js';
import { getSlotClaim, assignSlotClaim } from '@mastery-quest/game-core/gameRecord';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    const { gameId } = params;
    const game = await loadGame(gameId, platform);
    if (!game) return json({ error: 'Game not found' }, { status: 404 });

    const body = (await request.json()) as { slotIndex?: number; claimId?: string };
    const slot = body.slotIndex;
    const claimId = body.claimId;
    if (slot == null || !claimId) {
        return json({ error: 'slotIndex and claimId required' }, { status: 400 });
    }
    if (slot < 0 || slot >= game.players.length) {
        return json({ error: 'Invalid slot' }, { status: 400 });
    }

    const stored = getSlotClaim(game, slot);
    if (stored && stored !== claimId) {
        return json({ error: 'Invalid claim' }, { status: 403 });
    }
    if (!stored) {
        assignSlotClaim(game, slot, claimId);
        await saveGame(game, platform);
    }

    return json({ ok: true, game });
};
