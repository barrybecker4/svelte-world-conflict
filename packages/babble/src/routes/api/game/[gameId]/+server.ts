import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { redactGameForSlot } from '$lib/game/redact';
import { parseForSlotParam } from 'multiplayer-framework/shared';
import { requirePlatform } from 'multiplayer-framework/server';

export const GET: RequestHandler = async ({ params, url, platform }) => {
    const { gameId } = params;
    const storage = GameStorage.create(requirePlatform(platform));
    const game = await storage.getGame(gameId!);
    if (!game) {
        return json({ error: 'Game not found' }, { status: 404 });
    }

    const forSlot = parseForSlotParam(url.searchParams.get('forSlot'));
    return json(redactGameForSlot(game, forSlot));
};
