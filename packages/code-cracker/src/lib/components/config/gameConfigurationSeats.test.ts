import { describe, expect, it } from 'vitest';
import {
    buildCreateOptions,
    buildCreateSeats,
    clampMasterSlot,
    clampSeatCount,
    typedSeatCount,
    initialLocalSeats,
    resizeLocalSeats,
    type LocalSeat
} from './gameConfigurationSeats.js';

describe('initialLocalSeats', () => {
    it('starts with the creator and Open seats', () => {
        expect(initialLocalSeats(2)).toEqual([
            { kind: 'human', difficulty: 'medium' },
            { kind: 'open', difficulty: 'medium' }
        ]);
    });

    it('keeps added seats Open when the count is raised', () => {
        const seats = resizeLocalSeats(initialLocalSeats(2), 3);
        expect(seats.map(s => s.kind)).toEqual(['human', 'open', 'open']);
    });
});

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

describe('buildCreateSeats', () => {
    it('maps creator, open, and AI seats for the create API', () => {
        const seats: LocalSeat[] = [
            { kind: 'human', difficulty: 'medium' },
            { kind: 'open', difficulty: 'medium' },
            { kind: 'ai', difficulty: 'hard' },
            { kind: 'human', difficulty: 'easy' }
        ];
        expect(buildCreateSeats(seats, 'Ada')).toEqual([
            { kind: 'human', name: 'Ada' },
            { kind: 'open' },
            { kind: 'ai', difficulty: 'hard' },
            { kind: 'open' }
        ]);
    });
});

describe('clampMasterSlot / buildCreateOptions', () => {
    it('resets master when the seat count shrinks past it', () => {
        expect(clampMasterSlot(3, 2)).toBe(0);
        expect(clampMasterSlot(1, 3)).toBe(1);
    });

    it('normalizes out-of-range option fields', () => {
        const opts = buildCreateOptions({
            positions: 99,
            numColors: 1,
            scoringMode: 'easy',
            consistencyCheck: true,
            maxGuesses: 0,
            autoScoreSeconds: 999,
            aiThinkDelaySeconds: -1
        });
        expect(opts.positions).toBeLessThanOrEqual(7);
        expect(opts.numColors).toBeGreaterThanOrEqual(2);
        expect(opts.scoringMode).toBe('easy');
        expect(opts.consistencyCheck).toBe(true);
        expect(opts.maxGuesses).toBeGreaterThanOrEqual(1);
    });
});

describe('typedSeatCount', () => {
    it('applies an in-range count as soon as it is typed', () => {
        expect(typedSeatCount('5')).toBe(5);
        expect(typedSeatCount('12')).toBe(12);
    });

    it('ignores partial or out-of-range input until it is committed', () => {
        expect(typedSeatCount('')).toBeNull();
        expect(typedSeatCount('1')).toBeNull();
        expect(typedSeatCount('13')).toBeNull();
        expect(typedSeatCount('4.5')).toBeNull();
    });
});

describe('clampSeatCount', () => {
    it('clamps committed input into range', () => {
        expect(clampSeatCount('1')).toBe(2);
        expect(clampSeatCount('40')).toBe(12);
        expect(clampSeatCount('')).toBe(2);
        expect(clampSeatCount('6')).toBe(6);
    });
});
