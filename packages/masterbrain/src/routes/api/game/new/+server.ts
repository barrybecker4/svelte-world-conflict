import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { createInitialMasterbrain, guesserSlots } from '$lib/game/logic';
import type { AiDifficulty, GameOptions, GameRecord, Player, PlayerRole } from '$lib/game/types';
import { generateGameId, handleApiError } from '$lib/server/api-utils';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { MAX_PLAYERS, MIN_PLAYERS, PLAYER_COLORS } from '$lib/game/constants';
import { normalizeOptions } from '$lib/game/options';
import { activateGameFromLobby, canHostStart } from '$lib/game/startFromLobby';
import { requirePlatform, recordPlatformPlay } from 'multiplayer-framework/server';
import { redactGameForSlot } from '$lib/game/redact';

type SeatBody =
    | { kind: 'human'; name: string }
    | { kind: 'open' }
    | { kind: 'ai'; difficulty: AiDifficulty };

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
        if (d === 'easy' || d === 'medium' || d === 'hard') return { kind: 'ai', difficulty: d };
        return null;
    }
    return null;
}

function aiDisplayName(difficulty: AiDifficulty): string {
    const label = difficulty === 'easy' ? 'Easy' : difficulty === 'hard' ? 'Hard' : 'Medium';
    return `AI (${label})`;
}

function seatToPlayer(seat: SeatBody, slotIndex: number, role: PlayerRole): Player {
    const color = PLAYER_COLORS[slotIndex % PLAYER_COLORS.length];
    if (seat.kind === 'human') return { slotIndex, name: seat.name, color, isAI: false, role };
    if (seat.kind === 'open') return { slotIndex, name: '', color, isAI: false, role };
    return {
        slotIndex,
        name: aiDisplayName(seat.difficulty),
        color,
        isAI: true,
        aiDifficulty: seat.difficulty,
        role
    };
}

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

        let masterSlotIndex =
            typeof body.masterSlotIndex === 'number' ? Math.floor(body.masterSlotIndex) : 0;
        if (masterSlotIndex < 0 || masterSlotIndex >= seats.length) {
            return json({ error: 'Invalid masterSlotIndex' }, { status: 400 });
        }

        const humans = seats.filter(s => s.kind === 'human');
        if (humans.length < 1) {
            return json({ error: 'At least one human seat is required' }, { status: 400 });
        }

        const options: GameOptions = normalizeOptions(
            (body.options as Partial<GameOptions> | undefined) ?? undefined
        );

        const players: Player[] = seats.map((seat, i) =>
            seatToPlayer(seat, i, i === masterSlotIndex ? 'master' : 'guesser')
        );
        if (players.filter(p => p.role === 'guesser').length < 1) {
            return json({ error: 'At least one guesser seat is required' }, { status: 400 });
        }

        const hostSlotIndex = players.findIndex(p => p.role === 'master' && !p.isAI && p.name);
        const host =
            hostSlotIndex >= 0
                ? hostSlotIndex
                : players.findIndex(p => !p.isAI && p.name);
        if (host < 0) {
            return json({ error: 'Host human not found' }, { status: 400 });
        }
        if (creatorUserId && !players[host].isAI) players[host].userId = creatorUserId;

        const gameId = generateGameId();
        const now = Date.now();
        const game: GameRecord = {
            gameId,
            status: 'PENDING',
            players,
            masterbrain: createInitialMasterbrain(options, guesserSlots(players)),
            createdAt: now,
            lastMoveAt: now,
            lastUpdateAt: now,
            hostSlotIndex: host,
            masterSlotIndex
        };

        // Solo filled (all AI+human named) — still PENDING until start so Master can set secret
        // unless canHostStart and body.autoStart
        if (body.autoStart === true && canHostStart(game)) {
            activateGameFromLobby(game, now);
        }

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        await storage.saveGame(game);
        await GameStatsService.create(plat).recordGameStarted();
        void recordPlatformPlay(plat.env?.AUTH_KV, creatorUserId, 'masterbrain', 'started');

        if (game.status === 'PENDING') {
            try {
                await WebSocketNotifications.lobbyGameCreated(game);
            } catch {
                /* best-effort */
            }
        }
        if (game.status === 'ACTIVE') {
            await WebSocketNotifications.gameStarted(game);
            await WebSocketNotifications.gameUpdate(game);
        }

        return json({
            gameId,
            playerSlotIndex: host,
            player: players[host],
            game: redactGameForSlot(game, host),
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
