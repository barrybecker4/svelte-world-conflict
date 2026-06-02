import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { wsNotifyEnv } from '$lib/server/websocket/WebSocketNotifier';
import { applyPartyMergeAll } from '$lib/server/party/partyActions';
import { executePartyAction } from '$lib/server/party/partyRouteHandler';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as { playerSlot?: number; claimId?: string };
        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE') return json({ error: 'Game is not active' }, { status: 400 });

        const result = await executePartyAction(
            storage,
            game,
            { playerSlot: body.playerSlot, claimId: body.claimId },
            (g) => applyPartyMergeAll(g),
            wsNotifyEnv(platform)
        );
        if (!result.ok) {
            return json({ error: result.error }, { status: result.status });
        }

        return json({ game: result.game, systemMessage: result.systemMessage });
    } catch (error) {
        return handleApiError(error, 'merging all party groups');
    }
};
