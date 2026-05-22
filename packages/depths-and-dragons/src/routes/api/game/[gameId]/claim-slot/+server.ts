import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/WebSocketNotifier';
import {
    connectPlayerSlot,
    getSlotClaim,
    isSlotConnected,
    pruneStaleConnections,
    validateSlotClaim
} from '$lib/game/player/slotClaims';

class ClaimSlotRejected extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ClaimSlotRejected';
    }
}

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as { slotIndex?: number; claimId?: string };
        const slotIndex = body.slotIndex;
        const claimId = (body.claimId ?? '').trim();
        if (slotIndex == null || Number.isNaN(slotIndex) || !claimId) {
            return json({ error: 'slotIndex and claimId are required' }, { status: 400 });
        }

        const storage = GameStorage.create(platform!);
        const existing = await storage.getGame(params.gameId);
        if (!existing) return json({ error: 'Game not found' }, { status: 404 });
        if (existing.status !== 'ACTIVE' && existing.status !== 'PAUSED') {
            return json({ error: 'Game is not in progress' }, { status: 400 });
        }

        pruneStaleConnections(existing);
        const validationError = validateSlotClaim(existing, slotIndex, claimId);
        if (validationError) return json({ error: validationError }, { status: 409 });

        if (getSlotClaim(existing, slotIndex) === claimId && isSlotConnected(existing, slotIndex)) {
            return json({
                game: existing,
                playerSlotIndex: slotIndex,
                claimId
            });
        }

        const game = await storage.saveGameWithRetry(params.gameId, (g) => {
            pruneStaleConnections(g);
            const err = validateSlotClaim(g, slotIndex, claimId);
            if (err) throw new ClaimSlotRejected(err);
            connectPlayerSlot(g, slotIndex, claimId);
        });

        await WebSocketNotifications.gameUpdate(game, wsNotifyEnv(platform));

        return json({ game, playerSlotIndex: slotIndex, claimId });
    } catch (error) {
        if (error instanceof ClaimSlotRejected) {
            return json({ error: error.message }, { status: 409 });
        }
        if (error instanceof VersionConflictError) {
            return json({ error: error.message, retryable: true }, { status: 409 });
        }
        return handleApiError(error, 'claiming player slot');
    }
};
