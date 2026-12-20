import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { createNewGameRecord } from '#lib/game/lobby/initialState.js';
import { handleApiError, generateGameId } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { resolveCreateGameOptions } from '#lib/game/lobby/gameOptions.js';
import { activateGameFromLobby, isLobbyReadyToStart } from '#lib/game/lobby/startFromLobby.js';
import { redactGameForSlot } from '#lib/game/redact.js';
import { requirePlatform, recordPlatformPlay } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const body = (await request.json()) as Record<string, unknown> & { playerName?: string };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        const opts = resolveCreateGameOptions(body);
        const gameId = generateGameId();
        const game = createNewGameRecord(gameId, playerName, opts);
        if (creatorUserId && game.players[0]) {
            game.players[0].userId = creatorUserId;
        }

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        if (isLobbyReadyToStart(game)) {
            activateGameFromLobby(game, Date.now());
        }
        await storage.saveGame(game);
        if (game.status === 'ACTIVE') {
            await GameStatsService.create(plat).recordGameStarted(game);
        }
        void recordPlatformPlay(plat.env?.AUTH_KV, creatorUserId, 'babble', 'started');

        if (game.status === 'PENDING') {
            await WebSocketNotifications.lobbyGameCreated(game);
        }
        if (game.status === 'ACTIVE') {
            await WebSocketNotifications.gameStarted(game);
            await WebSocketNotifications.gameUpdate(game);
        }

        return json({
            gameId,
            roomCode: game.roomCode,
            playerSlotIndex: 0,
            player: game.players[0],
            game: game.status === 'ACTIVE' ? redactGameForSlot(game, 0) : game,
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
