import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { requirePlatform } from 'multiplayer-framework/server';
import { mutationLockSecret, mutationSetSecret } from '#lib/server/mutations.js';
import { redactGameForSlot } from '#lib/game/redact.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import type { ColorIndex } from '#lib/game/types.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) return json({ error: 'Missing gameId' }, { status: 400 });
        const body = (await request.json()) as {
            playerSlotIndex?: number;
            pegs?: ColorIndex[];
        };
        const slot = body.playerSlotIndex;
        if (typeof slot !== 'number') {
            return json({ error: 'playerSlotIndex required' }, { status: 400 });
        }
        if (!Array.isArray(body.pegs)) {
            return json({ error: 'pegs required' }, { status: 400 });
        }

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        let game = await storage.loadGame(gameId);
        if (!game) return json({ error: 'Game not found' }, { status: 404 });
        if (game.status !== 'ACTIVE') {
            return json({ error: 'Game is not active' }, { status: 400 });
        }
        if (slot !== game.masterSlotIndex) {
            return json({ error: 'Only the Master can lock the secret' }, { status: 403 });
        }

        game = mutationSetSecret(game, body.pegs);
        game = mutationLockSecret(game, Date.now());
        await storage.saveGame(game);
        await WebSocketNotifications.gameUpdate(game);

        return json({ success: true, game: redactGameForSlot(game, slot) });
    } catch (error) {
        return handleApiError(error, 'locking secret', 400);
    }
};
