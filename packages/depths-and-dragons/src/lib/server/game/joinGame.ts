import { json } from '@sveltejs/kit';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { WebSocketNotifications, wsNotifyEnv } from '$lib/server/websocket/WebSocketNotifier';
import { validatePlayerSetup } from '$lib/server/players/validatePlayerSetup';
import { applyJoinGameRequest, validateJoinGameRequest } from '$lib/server/players/joinGameRequest';
import type { PlayerSetup } from '@dnd/game-core/types';

export type JoinGameBody = {
    playerSetup?: PlayerSetup;
    slotIndex?: number;
    claimId?: string;
};

export async function handleJoinGame(
    gameId: string,
    body: JoinGameBody,
    platform: App.Platform
): Promise<Response> {
    const setupValidation = validatePlayerSetup(body.playerSetup);
    if (!setupValidation.valid || !setupValidation.setup) {
        return json({ error: setupValidation.error ?? 'Invalid character setup' }, { status: 400 });
    }

    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game) return json({ error: 'Game not found' }, { status: 404 });

    const validated = validateJoinGameRequest(game, {
        playerSetup: setupValidation.setup,
        slotIndex: body.slotIndex,
        claimId: body.claimId
    });
    if (!validated.ok) {
        return json({ error: validated.error }, { status: validated.status });
    }

    const { started, slot, claimId } = applyJoinGameRequest(
        game,
        validated.slot,
        validated.claimId,
        validated.playerSetup
    );
    await GameStatsService.create(platform).recordLobbyUpdate(game);
    await storage.saveGame(game);

    const notifyEnv = wsNotifyEnv(platform);
    if (started) {
        await WebSocketNotifications.lobbyGameRemoved(game.gameId, notifyEnv);
        await WebSocketNotifications.gameStarted(game, notifyEnv);
    } else {
        await WebSocketNotifications.lobbyGameUpdated(game, notifyEnv);
    }
    await WebSocketNotifications.gameUpdate(game, notifyEnv);

    return json({
        playerSlotIndex: slot,
        claimId,
        player: game.players[slot],
        game,
        started
    });
}
