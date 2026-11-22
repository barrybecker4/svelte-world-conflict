import { describe, expect, it } from 'vitest';
import { resizeLocalSeats, type LocalSeat } from './gameConfigurationSeats.js';

describe('resizeLocalSeats', () => {
    it('clones the previous seat when increasing the count', () => {
        const seats: LocalSeat[] = [
            { kind: 'human', difficulty: 'medium' },
            { kind: 'ai', difficulty: 'hard' }
        ];

        const next = resizeLocalSeats(seats, 4);

        expect(next).toEqual([
            { kind: 'human', difficulty: 'medium' },
            { kind: 'ai', difficulty: 'hard' },
            { kind: 'ai', difficulty: 'hard' },
            { kind: 'ai', difficulty: 'hard' }
        ]);
    });

    it('clones an open seat including difficulty when increasing', () => {
        const seats: LocalSeat[] = [
            { kind: 'human', difficulty: 'medium' },
            { kind: 'open', difficulty: 'easy' }
        ];

        expect(resizeLocalSeats(seats, 3)).toEqual([
            { kind: 'human', difficulty: 'medium' },
            { kind: 'open', difficulty: 'easy' },
            { kind: 'open', difficulty: 'easy' }
        ]);
    });

    it('trims seats when decreasing the count', () => {
        const seats: LocalSeat[] = [
            { kind: 'human', difficulty: 'medium' },
            { kind: 'ai', difficulty: 'hard' },
            { kind: 'open', difficulty: 'easy' }
        ];

        expect(resizeLocalSeats(seats, 2)).toEqual([
            { kind: 'human', difficulty: 'medium' },
            { kind: 'ai', difficulty: 'hard' }
        ]);
    });

    it('keeps seat 0 as human after resize', () => {
        const seats: LocalSeat[] = [
            { kind: 'open', difficulty: 'medium' },
            { kind: 'ai', difficulty: 'easy' }
        ];

        expect(resizeLocalSeats(seats, 3)[0]).toEqual({ kind: 'human', difficulty: 'medium' });
    });
});
