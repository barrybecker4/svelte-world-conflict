import { json } from '@sveltejs/kit';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/websocket/WebSocketNotifier';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { requireSlotClaimAuth } from '$lib/server/auth/gameActionAuth';

export type PauseGameBody = {
    playerSlot?: number;
    claimId?: string;
};

export async function handlePauseGame(
    gameId: string,
    body: PauseGameBody,
    platform: App.Platform
): Promise<Response> {
    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game) return json({ error: 'Game not found' }, { status: 404 });
    if (game.status !== 'ACTIVE') return json({ error: 'Game not active' }, { status: 400 });

    const auth = requireSlotClaimAuth(game, body.playerSlot, body.claimId, { requireConnected: true });
    if (!auth.ok) return json({ error: auth.error }, { status: auth.status });

    game.status = 'PAUSED';
    await storage.saveGame(game, bumpLastUpdateAt(game));
    await WebSocketNotifications.gameUpdate(game, wsNotifyEnv(platform));

    return json({ game, message: 'Game paused' });
}
