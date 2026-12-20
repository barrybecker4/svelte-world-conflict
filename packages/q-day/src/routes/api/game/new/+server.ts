import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { createInitialState } from '#lib/game/logic.js';
import type { GameRecord, Player } from '#lib/game/types.js';
import { generateGameId, handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { DEFAULT_MAX_PLAYERS, MAX_PLAYERS, PLAYER_COLORS } from '#lib/game/constants.js';
import { isDifficulty } from '#lib/core/coop/difficulty.js';
import { requirePlatform, recordPlatformPlay } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const body = (await request.json()) as {
            playerName?: string;
            maxPlayers?: number;
            seed?: number;
            maxEpochs?: number;
            qDayThreshold?: number;
            difficulty?: string;
        };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        const requestedMax = body.maxPlayers ?? DEFAULT_MAX_PLAYERS;
        const maxPlayers =
            typeof requestedMax === 'number' && requestedMax >= 2 && requestedMax <= MAX_PLAYERS
                ? requestedMax
                : DEFAULT_MAX_PLAYERS;
        const seed =
            typeof body.seed === 'number' && Number.isFinite(body.seed)
                ? Math.abs(Math.floor(body.seed)) % 1_000_000
                : Date.now() % 1_000_000;
        const difficulty = isDifficulty(body.difficulty) ? body.difficulty : undefined;
        const maxEpochs =
            typeof body.maxEpochs === 'number' && body.maxEpochs >= 1 && body.maxEpochs <= 8
                ? Math.floor(body.maxEpochs)
                : undefined;
        const qDayThreshold =
            typeof body.qDayThreshold === 'number' && body.qDayThreshold >= 1 && body.qDayThreshold <= 8
                ? Math.floor(body.qDayThreshold)
                : maxEpochs;
        const gameId = generateGameId();
        const creator: Player = {
            slotIndex: 0,
            name: playerName,
            color: PLAYER_COLORS[0],
            isAI: false,
            userId: creatorUserId
        };
        const players: Player[] = [creator];
        for (let slot = 1; slot < maxPlayers; slot++) {
            players.push({
                slotIndex: slot,
                name: '',
                color: PLAYER_COLORS[slot] ?? PLAYER_COLORS[1],
                isAI: false
            });
        }
        const now = Date.now();
        const game: GameRecord = {
            gameId,
            status: 'PENDING',
            hostSlotIndex: 0,
            players,
            qDayState: createInitialState(gameId, seed, undefined, { maxEpochs, qDayThreshold, difficulty }),
            createdAt: now,
            lastMoveAt: now,
            lastUpdateAt: now,
            currentPlayerSlot: 0
        };

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        await storage.saveGame(game);
        void recordPlatformPlay(plat.env?.AUTH_KV, creatorUserId, 'q-day', 'started');

        try {
            await WebSocketNotifications.lobbyGameCreated(game);
        } catch {
            // Lobby notify is best-effort; create still succeeds.
        }

        return json({
            gameId,
            roomCode: game.roomCode,
            playerSlotIndex: creator.slotIndex,
            player: creator,
            gameState: game.qDayState,
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
