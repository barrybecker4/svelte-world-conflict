import { createInitialCodeCracker, guesserSlots } from '#lib/game/logic.js';
import type { AiDifficulty, GameOptions, GameRecord, Player, PlayerRole } from '#lib/game/types.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { normalizeOptions } from '#lib/game/options.js';
import {
    activateGameFromLobby,
    aiDisplayName,
    canHostStart,
    withNumberedAiNames
} from '#lib/game/startFromLobby.js';

export type SeatBody =
    | { kind: 'human'; name: string }
    | { kind: 'open' }
    | { kind: 'ai'; difficulty: AiDifficulty };

export type CreateGameInput = {
    seats: SeatBody[];
    masterSlotIndex: number;
    options?: Partial<GameOptions>;
    creatorUserId: string | null;
    gameId: string;
    now?: number;
};

export type CreateGameOk = { ok: true; game: GameRecord };
export type CreateGameErr = { ok: false; error: string; status: number };

export function normalizeSeat(raw: unknown): SeatBody | null {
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

export function seatToPlayer(seat: SeatBody, slotIndex: number, role: PlayerRole): Player {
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

function pickHostSlotIndex(players: Player[]): number {
    const masterHost = players.findIndex(p => p.role === 'master' && !p.isAI && p.name);
    if (masterHost >= 0) return masterHost;
    return players.findIndex(p => !p.isAI && p.name);
}

export function buildNewGameRecord(input: CreateGameInput): CreateGameOk | CreateGameErr {
    const { seats, creatorUserId, gameId } = input;
    const now = input.now ?? Date.now();
    let masterSlotIndex = Math.floor(input.masterSlotIndex);
    if (masterSlotIndex < 0 || masterSlotIndex >= seats.length) {
        return { ok: false, error: 'Invalid masterSlotIndex', status: 400 };
    }

    if (seats.filter(s => s.kind === 'human').length < 1) {
        return { ok: false, error: 'At least one human seat is required', status: 400 };
    }

    const options = normalizeOptions(input.options);
    const players: Player[] = withNumberedAiNames(
        seats.map((seat, i) => seatToPlayer(seat, i, i === masterSlotIndex ? 'master' : 'guesser'))
    );
    if (players.filter(p => p.role === 'guesser').length < 1) {
        return { ok: false, error: 'At least one guesser seat is required', status: 400 };
    }

    const host = pickHostSlotIndex(players);
    if (host < 0) {
        return { ok: false, error: 'Host human not found', status: 400 };
    }
    if (creatorUserId && !players[host].isAI) players[host].userId = creatorUserId;

    const game: GameRecord = {
        gameId,
        status: 'PENDING',
        players,
        codeCracker: createInitialCodeCracker(options, guesserSlots(players)),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        hostSlotIndex: host,
        masterSlotIndex
    };

    if (canHostStart(game)) {
        activateGameFromLobby(game, now);
    }

    return { ok: true, game };
}
