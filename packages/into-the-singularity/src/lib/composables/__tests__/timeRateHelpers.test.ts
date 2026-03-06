import { describe, expect, it } from 'vitest';
import { clampTimeRate, getHumanPlayerIds, MAX_TIME_RATE, MIN_TIME_RATE } from '../timeRateHelpers';
import { parseTimeRateValue } from '../time-rate/timeRateParsing';

describe('timeRate helpers', () => {
    it('clamps invalid or out-of-range rates', () => {
        expect(clampTimeRate(Number.NaN)).toBe(MIN_TIME_RATE);
        expect(clampTimeRate(-1)).toBe(MIN_TIME_RATE);
        expect(clampTimeRate(25)).toBe(MAX_TIME_RATE);
    });

    it('parses only finite numeric input values', () => {
        expect(parseTimeRateValue('4.25')).toBe(4.25);
        expect(parseTimeRateValue('100')).toBe(MAX_TIME_RATE);
        expect(parseTimeRateValue('not-a-number')).toBeNull();
    });

    it('filters AI voters out of the human voter set', () => {
        const gameState = {
            timeControl: {
                playerVotes: new Map([
                    ['human-1', 1],
                    ['ai-1', 2],
                    ['human-2', 3]
                ])
            }
        };

        const players = [
            { playerId: 'human-1', isAI: false },
            { playerId: 'ai-1', isAI: true },
            { playerId: 'human-2', isAI: false }
        ];

        expect(Array.from(getHumanPlayerIds(gameState as never, players as never))).toEqual([
            'human-1',
            'human-2'
        ]);
    });
});
