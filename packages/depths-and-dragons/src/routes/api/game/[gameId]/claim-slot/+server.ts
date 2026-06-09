import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/websocket/WebSocketNotifier';
import { executeClaimPlayerSlot } from '$lib/server/players/claimPlayerSlot';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const body = (await request.json()) as { slotIndex?: number; claimId?: string };
        const slotIndex = body.slotIndex;
        const claimId = (body.claimId ?? '').trim();
        if (slotIndex == null || Number.isNaN(slotIndex) || !claimId) {
            return json({ error: 'slotIndex and claimId are required' }, { status: 400 });
        }

        const storage = GameStorage.create(validPlatform);
        const existing = await storage.getGame(params.gameId);
        if (!existing) return json({ error: 'Game not found' }, { status: 404 });
        if (existing.status !== 'ACTIVE' && existing.status !== 'PAUSED') {
            return json({ error: 'Game is not in progress' }, { status: 400 });
        }

        const result = await executeClaimPlayerSlot(storage, params.gameId, existing, {
            slotIndex,
            claimId
        });
        if (!result.ok) {
            return json(
                { error: result.error, retryable: result.retryable },
                { status: result.status }
            );
        }

        if (!result.idempotent) {
            await WebSocketNotifications.gameUpdate(result.game, wsNotifyEnv(validPlatform));
        }

        return json({
            game: result.game,
            playerSlotIndex: result.playerSlotIndex,
            claimId: result.claimId
        });
    } catch (error) {
        return handleApiError(error, 'claiming player slot');
    }
};
