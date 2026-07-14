import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { placeWithRetry } from '$lib/server/mutateWithRetry';
import { redactGameForSlot } from '$lib/game/redact';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { requirePlatform } from 'multiplayer-framework/server';
import type { PlacementTile } from '$lib/game/types';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId!;
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            placements?: PlacementTile[];
        };
        const slot = body.playerSlotIndex;
        if (slot == null || !Array.isArray(body.placements)) {
            return json({ error: 'playerSlotIndex and placements required' }, { status: 400 });
        }

        const storage = GameStorage.create(requirePlatform(platform));
        const outcome = await placeWithRetry(storage, gameId, slot, body.placements);

        if (outcome.kind === 'error') {
            return json({ error: outcome.error }, { status: outcome.status });
        }
        if (outcome.kind === 'rejected') {
            return json(
                { ok: false, reason: outcome.reason, invalidWords: outcome.invalidWords },
                { status: 200 }
            );
        }

        await WebSocketNotifications.gameUpdate(outcome.game);
        if (outcome.game.status === 'COMPLETED') {
            await WebSocketNotifications.lobbyGameRemoved(gameId);
        }

        return json({
            ok: true,
            game: redactGameForSlot(outcome.game, slot)
        });
    } catch (error) {
        return handleApiError(error, 'placing tiles');
    }
};
