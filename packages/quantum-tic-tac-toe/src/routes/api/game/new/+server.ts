import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/GameStorage.js';
import { createInitialState } from '#lib/game/logic/index.js';
import type { AiDifficulty, GameRecord, Player } from '#lib/game/types.js';
import { generateGameId, handleApiError } from '#lib/server/api-utils.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { requirePlatform, recordPlatformPlay } from 'multiplayer-framework/server';

type SeatBody = { kind: 'human'; name: string } | { kind: 'open' } | { kind: 'ai'; difficulty: AiDifficulty };

function normalizeSeat(raw: unknown): SeatBody | null {
    if (!raw || typeof raw !== 'object') return null;
    const o = raw as Record<string, unknown>;
    const kind = o.kind;
    if (kind === 'open') return { kind: 'open' };
    if (kind === 'human') {
        const name = typeof o.name === 'string' ? o.name.trim() : '';
        if (!name) return null;
        return { kind: 'human', name };
    }
    if (kind === 'ai') {
        const d = o.difficulty;
        if (d === 'easy' || d === 'medium' || d === 'hard' || d === 'very_hard') {
            return { kind: 'ai', difficulty: d };
        }
        return null;
    }
    return null;
}

function aiDisplayName(difficulty: AiDifficulty): string {
    const label =
        difficulty === 'easy'
            ? 'Easy'
            : difficulty === 'medium'
              ? 'Medium'
              : difficulty === 'hard'
                ? 'Hard'
                : 'Very hard';
    return `AI (${label})`;
}

function seatToPlayer(seat: SeatBody, slotIndex: 0 | 1): Player {
    const color = PLAYER_COLORS[slotIndex];
    if (seat.kind === 'human') {
        return { slotIndex, name: seat.name, color, isAI: false };
    }
    if (seat.kind === 'open') {
        return { slotIndex, name: '', color, isAI: false };
    }
    return {
        slotIndex,
        name: aiDisplayName(seat.difficulty),
        color,
        isAI: true,
        aiDifficulty: seat.difficulty
    };
}

function parseSeats(body: Record<string, unknown>): SeatBody[] | null {
    const seatsRaw = body.seats;
    if (Array.isArray(seatsRaw) && seatsRaw.length === 2) {
        const a = normalizeSeat(seatsRaw[0]);
        const b = normalizeSeat(seatsRaw[1]);
        if (!a || !b) return null;
        return [a, b];
    }
    const legacyName = typeof body.playerName === 'string' ? body.playerName.trim() : '';
    if (legacyName) {
        return [
            { kind: 'human', name: legacyName },
            { kind: 'ai', difficulty: 'medium' }
        ];
    }
    return null;
}

function validateSeats(seats: SeatBody[]): string | null {
    if (seats.length !== 2) return 'Exactly two seats are required';
    let humans = 0;
    let opens = 0;
    let ais = 0;
    for (const s of seats) {
        if (s.kind === 'human') humans++;
        else if (s.kind === 'open') opens++;
        else ais++;
    }
    if (humans !== 1) return 'Exactly one human player is required';
    if (opens === 1 && ais === 0) return null;
    if (opens === 0 && ais === 1) return null;
    return 'Second seat must be either open or an AI player';
}

export const POST: RequestHandler = async ({ request, platform, locals }) => {
    try {
        const creatorUserId = locals.user?.emailVerifiedAt ? locals.user.id : null;
        const body = (await request.json()) as Record<string, unknown>;
        const seats = parseSeats(body);
        if (!seats) {
            return json(
                { error: 'Invalid body: provide seats [human, open|ai] or playerName (legacy)' },
                { status: 400 }
            );
        }
        const err = validateSeats(seats);
        if (err) {
            return json({ error: err }, { status: 400 });
        }

        const gameId = generateGameId();
        const players: Player[] = [seatToPlayer(seats[0], 0), seatToPlayer(seats[1], 1)];
        const hostSlotIndex = (seats[0].kind === 'human' ? 0 : 1) as 0 | 1;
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
            quantumState: createInitialState(gameId),
            createdAt: now,
            lastMoveAt: now,
            lastUpdateAt: now,
            currentPlayerSlot: 0,
            hostSlotIndex
        };

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        await storage.saveGame(game);

        const statsService = GameStatsService.create(plat);
        await statsService.recordGameStarted();
        void recordPlatformPlay(plat.env?.AUTH_KV, creatorUserId, 'quantum-tic-tac-toe', 'started');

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
            gameState: game.quantumState,
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game', { platform: requirePlatform(platform) });
    }
};
