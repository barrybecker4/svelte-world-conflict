import { json } from '@sveltejs/kit';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/websocket/WebSocketNotifier';
import { activateGameFromLobby, isLobbyReadyToStart } from '@dnd/game-core/lifecycle/phases';
import { requireSlotClaimAuth } from '$lib/server/auth/gameActionAuth';

export type StartGameBody = {
    hostSlotIndex?: number;
    claimId?: string;
};

export async function handleStartGame(
    gameId: string,
    body: StartGameBody,
    platform: App.Platform
): Promise<Response> {
    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game) return json({ error: 'Game not found' }, { status: 404 });
    if (game.status !== 'PENDING') return json({ error: 'Game not in lobby' }, { status: 400 });

    const auth = requireSlotClaimAuth(game, body.hostSlotIndex, body.claimId, { requireHost: true });
    if (!auth.ok) return json({ error: auth.error }, { status: auth.status });
    if (!isLobbyReadyToStart(game)) {
        return json({ error: 'Not all players have joined' }, { status: 400 });
    }

    activateGameFromLobby(game, Date.now());
    await storage.saveGame(game);
    const notifyEnv = wsNotifyEnv(platform);
    await WebSocketNotifications.lobbyGameRemoved(game.gameId, notifyEnv);
    await WebSocketNotifications.gameStarted(game, notifyEnv);
    await WebSocketNotifications.gameUpdate(game, notifyEnv);

    return json({ game });
}
