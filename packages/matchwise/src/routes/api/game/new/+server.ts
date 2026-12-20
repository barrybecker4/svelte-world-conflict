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
import { parseCreateGameBody } from '#lib/server/requestBodies.js';
import { requirePlatform, recordPlatformPlay } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const parsed = parseCreateGameBody(await request.json());
        if (!parsed.ok) {
            return json({ error: parsed.error }, { status: parsed.status });
        }

        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        const { maxPlayers, settings } = resolveCreateGameOptions(parsed.value);
        const gameId = generateGameId();
        const game = createNewGameRecord(gameId, parsed.value.playerName, maxPlayers, PLAYER_COLORS, settings);
        if (creatorUserId && game.players[0]) {
            game.players[0].userId = creatorUserId;
        }

        if (isLobbyReadyToStart(game)) {
            activateGameFromLobby(game, Date.now());
        }

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        await storage.saveGame(game);
        await GameStatsService.create(plat).recordGameStarted(game);
        void recordPlatformPlay(plat.env?.AUTH_KV, creatorUserId, 'matchwise', 'started');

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
