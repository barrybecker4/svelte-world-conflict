import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { generateGameId, handleApiError } from '#lib/server/api-utils.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { MAX_PLAYERS, MIN_PLAYERS } from '#lib/game/constants.js';
import { requirePlatform, recordPlatformPlay } from 'multiplayer-framework/server';
import { redactGameForSlot } from '#lib/game/redact.js';
import type { GameOptions } from '#lib/game/types.js';
import { buildNewGameRecord, normalizeSeat, type SeatBody } from '#lib/server/createGame.js';

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        const body = (await request.json()) as Record<string, unknown>;
        const seatsRaw = body.seats;
        if (!Array.isArray(seatsRaw) || seatsRaw.length < MIN_PLAYERS || seatsRaw.length > MAX_PLAYERS) {
            return json(
                { error: `Provide seats array length ${MIN_PLAYERS}-${MAX_PLAYERS}` },
                { status: 400 }
            );
        }
        const seats: SeatBody[] = [];
        for (const raw of seatsRaw) {
            const s = normalizeSeat(raw);
            if (!s) return json({ error: 'Invalid seat' }, { status: 400 });
            seats.push(s);
        }

        const masterSlotIndex =
            typeof body.masterSlotIndex === 'number' ? body.masterSlotIndex : 0;

        const built = buildNewGameRecord({
            seats,
            masterSlotIndex,
            options: (body.options as Partial<GameOptions> | undefined) ?? undefined,
            creatorUserId,
            gameId: generateGameId()
        });
        if (!built.ok) return json({ error: built.error }, { status: built.status });

        const { game } = built;
        const host = game.hostSlotIndex;
        const plat = requirePlatform(platform);
        await GameStorage.create(plat).saveGame(game);
        await GameStatsService.create(plat).recordGameStarted(game);
        void recordPlatformPlay(plat.env?.AUTH_KV, creatorUserId, 'code-cracker', 'started');

        if (game.status === 'PENDING') {
            await WebSocketNotifications.lobbyGameCreated(game);
        }
        if (game.status === 'ACTIVE') {
            await WebSocketNotifications.gameStarted(game);
            await WebSocketNotifications.gameUpdate(game);
        }

        return json({
            gameId: game.gameId,
            roomCode: game.roomCode,
            playerSlotIndex: host,
            player: game.players[host],
            game: redactGameForSlot(game, host),
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
