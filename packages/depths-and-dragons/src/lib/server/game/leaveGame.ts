import { json } from '@sveltejs/kit';
import { requireSlotClaimAuth } from '../auth/gameActionAuth';
import { GameStorage } from '../storage/GameStorage';
import { VersionConflictError } from '../storage/gameStorageErrors';
import { WebSocketNotifications, wsNotifyEnv } from '../websocket/WebSocketNotifier';
import { releaseLobbySeat, lobbySnapshot, type LobbyRecord } from './pendingRoster';

export type LeaveGameBody = { slotIndex: number; claimId: string };

export async function handleLeaveGame(gameId: string, body: LeaveGameBody, platform: App.Platform): Promise<Response> {
    if (!Number.isInteger(body.slotIndex) || typeof body.claimId !== 'string') {
        return json({ error: 'slotIndex and claimId are required' }, { status: 400 });
    }
    const storage = GameStorage.create(platform);
    const game: LobbyRecord | null = await storage.getGame(gameId);
    if (!game) return json({ error: 'Game not found' }, { status: 404 });
    if (game.status !== 'PENDING') return json({ error: 'Game is not pending' }, { status: 409 });
    const auth = requireSlotClaimAuth(game, body.slotIndex, body.claimId);
    if (!auth.ok) return json({ error: auth.error }, { status: auth.status });

    const env = wsNotifyEnv(platform);
    if (!releaseLobbySeat(game, body.slotIndex)) {
        if (!(await storage.deleteGame(gameId, game))) {
            return json({ error: 'Failed to close game' }, { status: 500 });
        }
        await WebSocketNotifications.lobbyGameRemoved(gameId, env);
        await WebSocketNotifications.gameUpdate({ ...lobbySnapshot(game), status: 'COMPLETED' }, env);
        return json({ success: true, gameDeleted: true });
    }
    try {
        await storage.saveGame(game, game.lastUpdateAt);
    } catch (error) {
        if (error instanceof VersionConflictError) return json({ error: error.message }, { status: 409 });
        throw error;
    }
    await WebSocketNotifications.lobbyGameUpdated(game, env);
    await WebSocketNotifications.gameUpdate(game, env);
    return json({ success: true, game: lobbySnapshot(game) });
}
