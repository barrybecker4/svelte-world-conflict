import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { redactGameForApi } from '$lib/game/redact';

export const GET: RequestHandler = async ({ params, url, platform }) => {
    const { gameId } = params;
    const storage = GameStorage.create(platform!);
    const game = await storage.getGame(gameId!);
    if (!game) {
        return json({ error: 'Game not found' }, { status: 404 });
    }

    const forSlotRaw = url.searchParams.get('forSlot');
    const forSlot =
        forSlotRaw === null || forSlotRaw === ''
            ? null
            : Number.isFinite(Number(forSlotRaw))
              ? Number(forSlotRaw)
              : null;

    return json(redactGameForApi(game, forSlot));
};
