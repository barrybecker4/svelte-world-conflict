import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { createNewGameRecord } from '#lib/game/initialState.js';
import { handleApiError, generateGameId } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import {
    DEFAULT_MAX_PLAYERS,
    DEFAULT_TOTAL_ROUNDS,
    MAX_PLAYERS,
    MAX_TOTAL_ROUNDS,
    MIN_TOTAL_ROUNDS,
    PLAYER_COLORS
} from '#lib/game/constants.js';
import type { Difficulty } from '#lib/game/types.js';
import { activateGameFromLobby, isLobbyReadyToStart } from '#lib/game/startFromLobby.js';
import { redactGameForApi } from '#lib/game/redact.js';
import { requirePlatform, recordPlatformPlay } from 'multiplayer-framework/server';

function clamp(n: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, n));
}

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const body = (await request.json()) as {
            playerName?: string;
            maxPlayers?: number;
            difficulty?: Difficulty;
            totalRounds?: number;
        };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;

        const diff: Difficulty =
            body.difficulty === 'easy' || body.difficulty === 'medium' || body.difficulty === 'hard'
                ? body.difficulty
                : 'medium';

        const maxPlayers = clamp(
            typeof body.maxPlayers === 'number' ? body.maxPlayers : DEFAULT_MAX_PLAYERS,
            1,
            Math.min(MAX_PLAYERS, PLAYER_COLORS.length)
        );

        const totalRounds = clamp(
            typeof body.totalRounds === 'number' ? body.totalRounds : DEFAULT_TOTAL_ROUNDS,
            MIN_TOTAL_ROUNDS,
            MAX_TOTAL_ROUNDS
        );

        const gameId = generateGameId();
        const game = createNewGameRecord(gameId, playerName, maxPlayers, PLAYER_COLORS, diff, totalRounds);
        if (creatorUserId && game.players[0]) {
            game.players[0].userId = creatorUserId;
        }

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        if (isLobbyReadyToStart(game)) {
            activateGameFromLobby(game, Date.now());
        }
        await storage.saveGame(game);

        const statsService = GameStatsService.create(plat);
        await statsService.recordGameStarted();
        void recordPlatformPlay(plat.env?.AUTH_KV, creatorUserId, 'fermi-showdown', 'started');

        if (game.status === 'PENDING') {
            try {
                await WebSocketNotifications.lobbyGameCreated(game);
            } catch {
                // Lobby notify is best-effort; create still succeeds.
            }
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
