import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { createNewGameRecord } from '$lib/game/initialState';
import { handleApiError, generateGameId } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import {
    DEFAULT_MAX_PLAYERS,
    DEFAULT_ROUND_DURATION_MINUTES,
    MAX_PLAYERS,
    MAX_ROUND_DURATION_MINUTES,
    MAX_ROUND_DURATION_MS,
    MIN_ROUND_DURATION_MINUTES,
    MIN_ROUND_DURATION_MS,
    PLAYER_COLORS,
    resolveBoardSize
} from '$lib/game/constants';
import { activateGameFromLobby, isLobbyReadyToStart } from '$lib/game/startFromLobby';
import { redactGameForApi } from '$lib/game/redact';

function clamp(n: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, n));
}

export const POST: RequestHandler = async ({ request, platform }) => {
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

        const maxPlayers = clamp(
            typeof body.maxPlayers === 'number' ? body.maxPlayers : DEFAULT_MAX_PLAYERS,
            1,
            Math.min(MAX_PLAYERS, PLAYER_COLORS.length)
        );

        const minutes = clamp(
            typeof body.roundDurationMinutes === 'number'
                ? body.roundDurationMinutes
                : DEFAULT_ROUND_DURATION_MINUTES,
            MIN_ROUND_DURATION_MINUTES,
            MAX_ROUND_DURATION_MINUTES
        );
        const roundDurationMs = clamp(minutes * 60_000, MIN_ROUND_DURATION_MS, MAX_ROUND_DURATION_MS);
        const boardSize = resolveBoardSize(body.boardSize);

        const gameId = generateGameId();
        const game = createNewGameRecord(
            gameId,
            playerName,
            maxPlayers,
            PLAYER_COLORS,
            roundDurationMs,
            boardSize
        );

        const storage = GameStorage.create(platform!);
        if (isLobbyReadyToStart(game)) {
            activateGameFromLobby(game, Date.now());
        }
        await storage.saveGame(game);
        await GameStatsService.create(platform!).recordGameStarted(game);

        if (game.status === 'PENDING') {
            await WebSocketNotifications.lobbyGameCreated(game);
        }
        if (game.status === 'ACTIVE') {
            await WebSocketNotifications.gameStarted(game);
            await WebSocketNotifications.gameUpdate(game);
        }

        return json({
            gameId,
            playerSlotIndex: 0,
            player: game.players[0],
            game: game.status === 'ACTIVE' ? redactGameForApi(game, 0) : game,
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
