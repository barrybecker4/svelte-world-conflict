import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import type { ContentRating, GameRecord, Player } from '#lib/game/types.js';
import { generateGameId, handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import {
    DEFAULT_MAX_PLAYERS,
    DEFAULT_TIME_LIMIT_MS,
    DEFAULT_TIMERS_ENABLED,
    MAX_PLAYERS,
    MIN_PLAYERS,
    PLAYER_COLORS,
    RATING_ORDER,
    timeLimitMsFromMinutes
} from '#lib/game/constants.js';
import { createPendingEthicsState } from '#lib/game/startFromLobby.js';
import { requirePlatform, recordPlatformPlay } from 'multiplayer-framework/server';

function clamp(n: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, n));
}

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const body = (await request.json()) as {
            playerName?: string;
            maxPlayers?: number;
            ratingCap?: ContentRating;
            tagFilter?: string[];
            timersEnabled?: boolean;
            timeLimitMinutes?: number;
        };
        const playerName = (body.playerName ?? '').trim();
        if (!playerName) {
            return json({ error: 'Player name is required' }, { status: 400 });
        }

        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        const maxPlayers = clamp(
            typeof body.maxPlayers === 'number' ? body.maxPlayers : DEFAULT_MAX_PLAYERS,
            MIN_PLAYERS,
            Math.min(MAX_PLAYERS, PLAYER_COLORS.length)
        );

        const ratingCap: ContentRating =
            body.ratingCap && (RATING_ORDER as readonly string[]).includes(body.ratingCap)
                ? body.ratingCap
                : 'teen';
        const tagFilter = Array.isArray(body.tagFilter)
            ? body.tagFilter
                  .filter(t => typeof t === 'string')
                  .map(t => t.trim())
                  .filter(Boolean)
            : [];
        const timersEnabled = typeof body.timersEnabled === 'boolean' ? body.timersEnabled : DEFAULT_TIMERS_ENABLED;
        const timeLimitMs =
            body.timeLimitMinutes !== undefined
                ? timeLimitMsFromMinutes(Number(body.timeLimitMinutes))
                : DEFAULT_TIME_LIMIT_MS;

        const gameId = generateGameId();
        const creator: Player = {
            slotIndex: 0,
            name: playerName,
            color: PLAYER_COLORS[0]!,
            isAI: false,
            userId: creatorUserId
        };
        const players: Player[] = [creator];
        for (let slot = 1; slot < maxPlayers; slot++) {
            players.push({
                slotIndex: slot,
                name: '',
                color: PLAYER_COLORS[slot % PLAYER_COLORS.length]!,
                isAI: false
            });
        }
        const now = Date.now();
        const game: GameRecord = {
            gameId,
            status: 'PENDING',
            hostSlotIndex: creator.slotIndex,
            maxPlayers,
            players,
            ethicsState: createPendingEthicsState(ratingCap, tagFilter, { timersEnabled, timeLimitMs }),
            createdAt: now,
            lastMoveAt: now,
            lastUpdateAt: now
        };

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        await storage.saveGame(game);
        await GameStatsService.create(plat).recordGameStarted(game);
        void recordPlatformPlay(plat.env?.AUTH_KV, creatorUserId, 'ethics-check', 'started');

        try {
            await WebSocketNotifications.lobbyGameCreated(game);
        } catch {
            // best-effort
        }

        return json({
            gameId,
            roomCode: game.roomCode,
            playerSlotIndex: creator.slotIndex,
            player: creator,
            game,
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
