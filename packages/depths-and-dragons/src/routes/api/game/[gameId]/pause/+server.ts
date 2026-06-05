import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/websocket/WebSocketNotifier';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { requireSlotClaimAuth } from '$lib/server/auth/gameActionAuth';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const body = (await request.json()) as { playerSlot?: number; claimId?: string };
        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE') return json({ error: 'Game not active' }, { status: 400 });

        const auth = requireSlotClaimAuth(game, body.playerSlot, body.claimId, {
            requireConnected: true
        });
        if (!auth.ok) return json({ error: auth.error }, { status: auth.status });

        game.status = 'PAUSED';
        await storage.saveGame(game, bumpLastUpdateAt(game));
        await WebSocketNotifications.gameUpdate(game, wsNotifyEnv(platform));

        return json({ game, message: 'Game paused' });
    } catch (error) {
        return handleApiError(error, 'pausing game');
    }
};
