import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/websocket/WebSocketNotifier';
import { applyPartyMerge } from '$lib/server/party/partyActions';
import { executePartyAction } from '$lib/server/party/partyRouteHandler';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as {
            playerSlot?: number;
            withGroupId?: string;
            claimId?: string;
        };
        const playerSlot = body.playerSlot;
        const withGroupId = body.withGroupId;
        if (playerSlot == null || !withGroupId) {
            return json({ error: 'playerSlot and withGroupId required' }, { status: 400 });
        }

        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE') return json({ error: 'Game is not active' }, { status: 400 });

        const result = await executePartyAction(
            storage,
            game,
            { playerSlot, claimId: body.claimId },
            (g) => applyPartyMerge(g, playerSlot, withGroupId),
            wsNotifyEnv(platform)
        );
        if (!result.ok) {
            return json({ error: result.error }, { status: result.status });
        }

        return json({ game: result.game, systemMessage: result.systemMessage });
    } catch (error) {
        return handleApiError(error, 'merging party groups');
    }
};
