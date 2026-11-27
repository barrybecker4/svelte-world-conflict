import type { CreateGameSeat } from '#lib/client/GameApiClient.js';
import type { AiDifficulty, GameOptions, ScoringMode } from '#lib/game/types.js';
import { normalizeOptions } from '#lib/game/options.js';
import { clampInt, MAX_PLAYERS, MIN_PLAYERS } from '#lib/game/constants.js';

export type SeatKind = 'human' | 'open' | 'ai';

export interface LocalSeat {
    kind: SeatKind;
    difficulty: AiDifficulty;
}

/** Creator plus Open seats, so a new game is ready to share; Start Anyway fills Open seats with AI. */
export function initialLocalSeats(n: number): LocalSeat[] {
    return resizeLocalSeats(
        [
            { kind: 'human', difficulty: 'medium' },
            { kind: 'open', difficulty: 'medium' }
        ],
        n
    );
}

/** Grow/shrink the local seat list; new seats clone the previous seat's attributes. */
export function resizeLocalSeats(seats: LocalSeat[], n: number): LocalSeat[] {
    const next = [...seats];
    while (next.length < n) {
        const prev = next[next.length - 1];
        next.push(prev ? { ...prev } : { kind: 'open', difficulty: 'medium' });
    }
    const trimmed = next.slice(0, n);
    if (trimmed[0]) trimmed[0] = { ...trimmed[0], kind: 'human' };
    return trimmed;
}

/** Seat count while typing: only whole numbers already in range, so partial input does not snap. */
export function typedSeatCount(raw: string): number | null {
    if (raw.trim() === '') return null;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < MIN_PLAYERS || n > MAX_PLAYERS) return null;
    return n;
}

export function clampSeatCount(raw: string): number {
    return clampInt(Number(raw), MIN_PLAYERS, MAX_PLAYERS);
}

export function clampMasterSlot(masterSlotIndex: number, seatCount: number): number {
    return masterSlotIndex >= seatCount ? 0 : masterSlotIndex;
}

/** Map local seat UI state to the create-game API payload. */
export function buildCreateSeats(seats: LocalSeat[], playerName: string): CreateGameSeat[] {
    return seats.map((s, i) => {
        if (i === 0 || s.kind === 'human') {
            if (i === 0) return { kind: 'human', name: playerName.trim() };
            return { kind: 'open' };
        }
        if (s.kind === 'open') return { kind: 'open' };
        return { kind: 'ai', difficulty: s.difficulty };
    });
}

export function buildCreateOptions(raw: {
    positions: number;
    numColors: number;
    scoringMode: ScoringMode;
    consistencyCheck: boolean;
    maxGuesses: number;
    autoScoreSeconds: number;
    aiThinkDelaySeconds: number;
}): GameOptions {
    return normalizeOptions(raw);
}
