import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { exchangeWithRetry } from '$lib/server/mutateWithRetry';
import { redactGameForSlot } from '$lib/game/redact';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId!;
        const body = (await request.json()) as { playerSlotIndex?: number; tileIds?: string[] };
        const slot = body.playerSlotIndex;
        if (slot == null || !Array.isArray(body.tileIds)) {
            return json({ error: 'playerSlotIndex and tileIds required' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await exchangeWithRetry(storage, gameId, slot, body.tileIds);

        if (outcome.kind === 'error') {
            return json({ error: outcome.error }, { status: outcome.status });
        }
        if (outcome.kind === 'rejected') {
            return json({ ok: false, reason: outcome.reason }, { status: 200 });
        }

        await WebSocketNotifications.gameUpdate(outcome.game);
        return json({
            ok: true,
            game: redactGameForSlot(outcome.game, slot)
        });
    } catch (error) {
        return handleApiError(error, 'exchanging tiles');
    }
};
