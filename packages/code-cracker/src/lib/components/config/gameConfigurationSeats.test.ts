import { describe, expect, it } from 'vitest';
import {
    boardSectionSummary,
    buildCreateOptions,
    buildCreateSeats,
    clampMasterSlot,
    clampSeatCount,
    countAiSeats,
    countOpenSeats,
    fillOpenSeatsWithAi,
    hasAiSeat,
    typedSeatCount,
    initialLocalSeats,
    playersExpandedSummary,
    playersSectionSummary,
    resizeLocalSeats,
    rulesSectionSummary,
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

describe('fillOpenSeatsWithAi / hasAiSeat', () => {
    it('fills every open seat with AI medium and keeps seat 0 human', () => {
        const seats: LocalSeat[] = [
            { kind: 'human', difficulty: 'easy' },
            { kind: 'open', difficulty: 'hard' },
            { kind: 'ai', difficulty: 'easy' },
            { kind: 'open', difficulty: 'easy' }
        ];
        expect(fillOpenSeatsWithAi(seats)).toEqual([
            { kind: 'human', difficulty: 'easy' },
            { kind: 'ai', difficulty: 'medium' },
            { kind: 'ai', difficulty: 'easy' },
            { kind: 'ai', difficulty: 'medium' }
        ]);
    });

    it('reports open and AI counts and whether any AI seat exists', () => {
        const seats: LocalSeat[] = [
            { kind: 'human', difficulty: 'medium' },
            { kind: 'open', difficulty: 'medium' },
            { kind: 'open', difficulty: 'medium' },
            { kind: 'ai', difficulty: 'hard' }
        ];
        expect(countOpenSeats(seats)).toBe(2);
        expect(countAiSeats(seats)).toBe(1);
        expect(hasAiSeat(seats)).toBe(true);
        expect(hasAiSeat(initialLocalSeats(2))).toBe(false);
    });
});

describe('section summaries', () => {
    it('builds the collapsed Players summary', () => {
        const seats: LocalSeat[] = [
            { kind: 'human', difficulty: 'medium' },
            { kind: 'open', difficulty: 'medium' },
            { kind: 'open', difficulty: 'medium' },
            { kind: 'ai', difficulty: 'medium' },
            { kind: 'ai', difficulty: 'hard' },
            { kind: 'open', difficulty: 'medium' },
            { kind: 'open', difficulty: 'medium' }
        ];
        expect(playersSectionSummary(7, seats)).toBe('7 players · 4 open · 2 AI');
    });

    it('builds the expanded Players muted line', () => {
        const seats = initialLocalSeats(7);
        expect(playersExpandedSummary(7, seats)).toBe('1 Master + 6 Guessers · 6 open · 0 AI');
        expect(playersExpandedSummary(2, initialLocalSeats(2))).toBe(
            '1 Master + 1 Guesser · 1 open · 0 AI'
        );
    });

    it('builds the Board summary', () => {
        expect(boardSectionSummary(4, 4, 12)).toBe('4 positions · 4 colors · 12 guesses');
    });

    it('builds the Rules summary with toggles, timer, and conditional AI delay', () => {
        expect(
            rulesSectionSummary({
                enhancedScoring: true,
                consistencyCheck: true,
                autoScoreSeconds: 10,
                aiThinkDelaySeconds: 2,
                hasAi: true
            })
        ).toBe('Enhanced scoring · Consistency check · Timer 10 s · AI delay 2 s');

        expect(
            rulesSectionSummary({
                enhancedScoring: false,
                consistencyCheck: false,
                autoScoreSeconds: 10,
                aiThinkDelaySeconds: 2,
                hasAi: false
            })
        ).toBe('Timer 10 s');

        expect(
            rulesSectionSummary({
                enhancedScoring: true,
                consistencyCheck: false,
                autoScoreSeconds: 15,
                aiThinkDelaySeconds: 0,
                hasAi: true
            })
        ).toBe('Enhanced scoring · Timer 15 s · AI delay 0 s');
    });
});
