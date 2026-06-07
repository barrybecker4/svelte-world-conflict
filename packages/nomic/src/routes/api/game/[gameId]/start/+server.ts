import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage, VersionConflictError } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { MIN_PLAYERS_TO_START } from '$lib/game/constants';
import { runEasyAiUntilIdle } from '$lib/game/engine/easyAi';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerSlotIndex?: number };
        const slot = body.playerSlotIndex;
        if (typeof slot !== 'number') {
            return json({ error: 'playerSlotIndex required' }, { status: 400 });
        }

        const storage = GameStorage.create(platform!);
        for (let attempt = 0; attempt < 6; attempt++) {
            const game = await storage.getGame(gameId);
            if (!game) {
                return json({ error: 'Game not found' }, { status: 404 });
            }
            if (game.status !== 'PENDING') {
                return json({ error: 'Game has already started or ended' }, { status: 400 });
            }
            if (slot !== game.hostSlotIndex) {
                return json({ error: 'Only the host can start the game' }, { status: 403 });
            }
            const count = game.players.filter(p => p.name).length;
            if (count < MIN_PLAYERS_TO_START) {
                return json({ error: `Need at least ${MIN_PLAYERS_TO_START} players` }, { status: 400 });
            }

            game.status = 'ACTIVE';
            const named = game.players.filter(p => p.name).map(p => p.id);
            game.nomic.turn.turnOrder = named;
            game.nomic.turn.currentIndex = 0;
            game.nomic.players = game.players;
            game.activity.push({ at: Date.now(), message: 'Game started.' });

            const now = Date.now();
            runEasyAiUntilIdle(game, now);

            try {
                await storage.saveGame(game, game.lastUpdateAt);
            } catch (e) {
                if (e instanceof VersionConflictError && attempt < 5) continue;
                throw e;
            }

            await WebSocketNotifications.gameStarted(game);
            await WebSocketNotifications.lobbyGameRemoved(gameId);
            return json({ game });
        }
        return json({ error: 'Too many concurrent updates' }, { status: 409 });
    } catch (error) {
        return handleApiError(error, 'starting game');
    }
};
