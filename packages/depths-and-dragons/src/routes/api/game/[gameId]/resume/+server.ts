import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/websocket/WebSocketNotifier';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { getAuthKv, getDepthsAuthConfig } from '$lib/server/auth/authConfig';
import { requireActiveEntitlement } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(params.gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'PAUSED') return json({ error: 'Game is not paused' }, { status: 400 });

        const kv = getAuthKv(platform);
        const env = (platform?.env ?? {}) as Record<string, unknown>;
        const config = getDepthsAuthConfig(env);
        if (game.hostUserId && kv) {
            const ent = await requireActiveEntitlement(kv, game.hostUserId, config);
            if (!ent.ok) {
                return json({ error: ent.message }, { status: 402 });
            }
        }

        game.status = 'ACTIVE';
        await storage.saveGame(game, bumpLastUpdateAt(game));
        const notifyEnv = wsNotifyEnv(platform);
        await WebSocketNotifications.resumeSession(game.gameId, notifyEnv);
        await WebSocketNotifications.gameUpdate(game, notifyEnv);

        return json({ game });
    } catch (error) {
        return handleApiError(error, 'resuming game');
    }
};
