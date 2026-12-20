import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { createNewGameRecord } from '#lib/game/initialState.js';
import { handleApiError, generateGameId } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { resolveCreateGameOptions } from '#lib/game/gameOptions.js';
import { activateGameFromLobby, isLobbyReadyToStart } from '#lib/game/startFromLobby.js';
import { redactGameForApi } from '#lib/game/redact.js';
import { requirePlatform, recordPlatformPlay } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const body = (await request.json()) as {
            playerName?: string;
            maxPlayers?: number;
            roundDurationMinutes?: number;
            boardSize?: number;
        };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        const { maxPlayers, roundDurationMs, boardSize } = resolveCreateGameOptions(body);
        const gameId = generateGameId();
        const game = createNewGameRecord(gameId, playerName, maxPlayers, PLAYER_COLORS, roundDurationMs, boardSize);
        if (creatorUserId && game.players[0]) {
            game.players[0].userId = creatorUserId;
        }

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        if (isLobbyReadyToStart(game)) {
            activateGameFromLobby(game, Date.now());
        }
        await storage.saveGame(game);
        await GameStatsService.create(plat).recordGameStarted(game);
        void recordPlatformPlay(plat.env?.AUTH_KV, creatorUserId, 'boggle', 'started');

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
            game: game.status === 'ACTIVE' ? redactGameForApi(game, 0) : game,
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
