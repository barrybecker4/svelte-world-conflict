import { json } from '@sveltejs/kit';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { forwardActiveMutation } from '#lib/server/game/room/gameRoomClient.js';
import type { PlayerEventBody } from '#lib/server/game/room/activeGameMutations/applyPlayerEvent.js';

export async function handlePlayerEventPost(params: {
    gameId: string;
    body: PlayerEventBody;
    platform: App.Platform;
}): Promise<Response> {
    const storage = GameStorage.create(params.platform);
    const game = await storage.getGame(params.gameId);

    if (!game) {
        return json({ success: true, message: 'Game not found (ignored)' });
    }

    if (game.status === 'PENDING') {
        return json({ success: true, message: 'Disconnect acknowledged (pending game unchanged)' });
    }

    if (game.status !== 'ACTIVE' || !game.gameState) {
        return json({ success: true, message: 'Event ignored (game not active or no state)' });
    }

    return forwardActiveMutation(params.platform, params.gameId, client =>
        client.forwardPlayerEvent(params.gameId, params.body)
    );
}
