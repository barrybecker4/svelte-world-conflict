import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { buildQuestionDeck } from '$lib/game/questionBank';
import { beginAnsweringPhase, initScoresForPlayers } from '$lib/game/phases';
import { MIN_PLAYERS } from '$lib/game/constants';
import { redactGameForApi } from '$lib/game/redact';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    try {
        const { gameId } = params;
        const body = (await request.json()) as { playerSlotIndex?: number };
        const slot = body.playerSlotIndex;

        const storage = GameStorage.create(platform!);
        const game = await storage.getGame(gameId!);
        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (game.status !== 'PENDING') {
            return json({ error: 'Game already started' }, { status: 400 });
        }
        if (typeof slot !== 'number' || slot !== game.hostSlotIndex) {
            return json({ error: 'Only the host can start the game' }, { status: 403 });
        }

        const joined = game.players.filter((p) => p.name).length;
        if (joined < MIN_PLAYERS) {
            return json({ error: `Need at least ${MIN_PLAYERS} players to start` }, { status: 400 });
        }

        const now = Date.now();
        game.status = 'ACTIVE';
        game.fermi.questionDeckIds = buildQuestionDeck(game.fermi.difficulty, game.fermi.totalRounds);
        initScoresForPlayers(game);
        beginAnsweringPhase(game, now);

        await storage.saveGame(game);

        await WebSocketNotifications.gameStarted(game);
        await WebSocketNotifications.gameUpdate(game);

        return json({ success: true, game: redactGameForApi(game, slot) });
    } catch (error) {
        return handleApiError(error, 'starting game');
    }
};
