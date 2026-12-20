import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { createInitialState } from '#lib/game/logic/index.js';
import type { AiDifficulty, GameRecord, Player_ } from '#lib/game/types.js';
import { generateGameId, handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { requirePlatform, recordPlatformPlay } from 'multiplayer-framework/server';

type SeatBody = { kind: 'human'; name: string } | { kind: 'open' } | { kind: 'ai'; difficulty: AiDifficulty };

function normalizeSeat(raw: unknown): SeatBody | null {
    if (!raw || typeof raw !== 'object') return null;
    const o = raw as Record<string, unknown>;
    if (o.kind === 'open') return { kind: 'open' };
    if (o.kind === 'human') {
        const name = typeof o.name === 'string' ? o.name.trim() : '';
        if (!name) return null;
        return { kind: 'human', name };
    }
    if (o.kind === 'ai') {
        const d = o.difficulty;
        if (d === 'easy' || d === 'medium' || d === 'hard') {
            return { kind: 'ai', difficulty: d };
        }
        return null;
    }
    return null;
}

function aiDisplayName(difficulty: AiDifficulty): string {
    return `AI (${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)})`;
}

function seatToPlayer(seat: SeatBody, slotIndex: 0 | 1): Player_ {
    const color = PLAYER_COLORS[slotIndex];
    if (seat.kind === 'human') return { slotIndex, name: seat.name, color, isAI: false };
    if (seat.kind === 'open') return { slotIndex, name: '', color, isAI: false };
    return { slotIndex, name: aiDisplayName(seat.difficulty), color, isAI: true, aiDifficulty: seat.difficulty };
}

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        const body = (await request.json()) as Record<string, unknown>;
        const seatsRaw = body.seats;
        if (!Array.isArray(seatsRaw) || seatsRaw.length !== 2) {
            return json({ error: 'Provide seats [seat0, seat1]' }, { status: 400 });
        }
        const seat0 = normalizeSeat(seatsRaw[0]);
        const seat1 = normalizeSeat(seatsRaw[1]);
        if (!seat0 || !seat1) {
            return json({ error: 'Invalid seat definition' }, { status: 400 });
        }

        const gameId = generateGameId();
        const players: Player_[] = [seatToPlayer(seat0, 0), seatToPlayer(seat1, 1)];
        const hostSlotIndex = (seat0.kind === 'human' ? 0 : 1) as 0 | 1;
        const hostPlayer = players[hostSlotIndex];
        if (creatorUserId && !hostPlayer.isAI) {
            hostPlayer.userId = creatorUserId;
        }
        const allFilled = players.every(p => p.name.length > 0);
        const status = allFilled ? ('ACTIVE' as const) : ('PENDING' as const);
        const now = Date.now();

        const game: GameRecord = {
            gameId,
            status,
            players,
            gameState: createInitialState(gameId),
            createdAt: now,
            lastMoveAt: now,
            lastUpdateAt: now,
            currentPlayerSlot: 0,
            hostSlotIndex
        };

        const storage = GameStorage.create(requirePlatform(platform));
        await storage.saveGame(game);
        void recordPlatformPlay(requirePlatform(platform).env?.AUTH_KV, creatorUserId, 'capablanca-shogi', 'started');

        if (status === 'PENDING') {
            try {
                await WebSocketNotifications.lobbyGameCreated(game);
            } catch {
                // Lobby notify is best-effort; create still succeeds.
            }
        }
        if (status === 'ACTIVE') {
            await WebSocketNotifications.gameStarted(game);
        }

        return json({
            gameId,
            roomCode: game.roomCode,
            playerSlotIndex: hostPlayer.slotIndex,
            player: hostPlayer,
            gameState: game.gameState,
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
