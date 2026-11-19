import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { WebSocketNotifications, wsNotifyEnv } from '#lib/server/websocket/WebSocketNotifier.js';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { getAuthKv, getDepthsAuthConfig } from '#lib/server/auth/authConfig.js';
import { requireActiveEntitlement } from 'multiplayer-framework/server';

export async function handleResumeGame(gameId: string, platform: App.Platform): Promise<Response> {
    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game) return json({ error: 'Game not found' }, { status: 404 });
    if (game.status !== 'PAUSED') return json({ error: 'Game is not paused' }, { status: 400 });

    if (game.hostUserId) {
        const kv = getAuthKv(platform);
        if (!kv) {
            return json({ error: 'Auth storage not configured' }, { status: 503 });
        }
        const env = (platform.env ?? {}) as Record<string, unknown>;
        const config = getDepthsAuthConfig(env);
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
}
