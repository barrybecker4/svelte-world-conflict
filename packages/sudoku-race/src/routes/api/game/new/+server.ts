import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { createNewGameRecord } from '#lib/game/lifecycle/createGameRecord.js';
import { handleApiError, generateGameId } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { resolveCreateGameOptions } from '#lib/game/gameOptions.js';
import { activateGameFromLobby, isLobbyReadyToStart } from '#lib/game/lifecycle/startFromLobby.js';
import { redactGameForApi } from '#lib/game/wire/redact.js';
import { requirePlatform, recordPlatformPlay } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const body = (await request.json()) as {
            playerName?: string;
            maxPlayers?: number;
            playMode?: string;
            difficulty?: string;
            gridSize?: number;
            allowValidation?: boolean;
            showValidationReasons?: boolean;
            allowPencilMarks?: boolean;
            allowCellNotes?: boolean;
            mistakeLimit?: number;
        };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        const opts = resolveCreateGameOptions(body);
        const gameId = generateGameId();
        const game = createNewGameRecord(gameId, playerName, opts.maxPlayers, PLAYER_COLORS, {
            playMode: opts.playMode,
            difficulty: opts.difficulty,
            gridSize: opts.gridSize,
            allowValidation: opts.allowValidation,
            showValidationReasons: opts.showValidationReasons,
            allowPencilMarks: opts.allowPencilMarks,
            allowCellNotes: opts.allowCellNotes,
            mistakeLimit: opts.mistakeLimit
        });
        if (creatorUserId && game.players[0]) {
            game.players[0].userId = creatorUserId;
        }

        const storage = GameStorage.create(requirePlatform(platform));
        if (isLobbyReadyToStart(game)) {
            activateGameFromLobby(game, Date.now());
        }
        await storage.saveGame(game);
        await GameStatsService.create(requirePlatform(platform)).recordGameStarted(game);
        void recordPlatformPlay(
            requirePlatform(platform).env?.AUTH_KV,
            creatorUserId,
            'sudoku-race',
            'started'
        );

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
