import type { AiDifficulty } from '#lib/game/types.js';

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
