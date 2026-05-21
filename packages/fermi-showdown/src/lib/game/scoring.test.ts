import { describe, expect, it } from 'vitest';
import { logWinklerLoss } from './logWinkler';
import {
    accuracyScore,
    calibrationScore,
    intervalScore,
    pickRoundLeaderSlot,
    totalScore
} from './scoring';
import {
    ACCURACY_LOG_PENALTY,
    ACCURACY_MAX,
    INTERVAL_LOSS_SCALE,
    INTERVAL_MAX,
    INTERVAL_MISS_MULTIPLIER
} from './scoringSpec';

describe('scoring', () => {
    describe('accuracyScore', () => {
        it('is perfect at exact match', () => {
            expect(accuracyScore(1000, 1000)).toBe(60);
        });

        it('drops with log distance', () => {
            expect(accuracyScore(100, 1000)).toBe(36);
            expect(accuracyScore(10, 1000)).toBe(12);
        });

        it('guards invalid numbers', () => {
            expect(accuracyScore(-1, 10)).toBe(0);
        });
    });

    describe('intervalScore (log-Winkler)', () => {
        const truth = 1000;

        it('rewards narrow containing intervals', () => {
            expect(intervalScore(500, 2000, truth)).toBe(34);
        });

        it('scores zero for very wide hit spanning four decades', () => {
            expect(intervalScore(100, 1_000_000, truth)).toBe(0);
        });

        it('scores zero when the band spans the full question axis', () => {
            const axisMin = 94;
            const axisMax = 93_800;
            expect(intervalScore(axisMin, axisMax, 5000, axisMin, axisMax)).toBe(0);
            expect(intervalScore(axisMin, axisMax, 5000)).toBeGreaterThan(0);
        });

        it('scores zero for large miss', () => {
            expect(intervalScore(1, 10, 100)).toBe(0);
        });

        it('narrower containing band beats wider band', () => {
            const narrow = intervalScore(700, 1400, truth);
            const wide = intervalScore(100, 10_000, truth);
            expect(narrow).toBeGreaterThan(wide);
        });

        it('barely missing can yield positive points unlike a large miss', () => {
            const barelyMiss = intervalScore(1001, 2000, truth);
            const largeMiss = intervalScore(1, 10, truth);
            expect(barelyMiss).toBeGreaterThan(0);
            expect(largeMiss).toBe(0);
        });

        it('calibrationScore alias matches intervalScore', () => {
            expect(calibrationScore(500, 2000, truth)).toBe(intervalScore(500, 2000, truth));
            expect(calibrationScore(500, 2000, truth, 100, 1e6)).toBe(
                intervalScore(500, 2000, truth, 100, 1e6)
            );
        });

        it('is bounded 0–40', () => {
            const cases: [number, number, number][] = [
                [500, 2000, truth],
                [100, 1_000_000, truth],
                [1, 10, 100],
                [900, 2000, truth]
            ];
            for (const [lo, hi, t] of cases) {
                const pts = intervalScore(lo, hi, t);
                expect(pts).toBeGreaterThanOrEqual(0);
                expect(pts).toBeLessThanOrEqual(40);
            }
        });

        it('guards invalid numbers', () => {
            expect(intervalScore(0, 10, 5)).toBe(0);
        });
    });

    describe('totalScore', () => {
        it('sums accuracy and interval', () => {
            const t = totalScore(1000, 500, 2000, 1000);
            expect(t).toBe(accuracyScore(1000, 1000) + intervalScore(500, 2000, 1000));
        });
    });

    describe('scoringSpec constants', () => {
        it('matches documented tutorial values', () => {
            expect(ACCURACY_MAX).toBe(60);
            expect(ACCURACY_LOG_PENALTY).toBe(24);
            expect(INTERVAL_MAX).toBe(40);
            expect(INTERVAL_LOSS_SCALE).toBe(10);
            expect(INTERVAL_MISS_MULTIPLIER).toBe(20);
        });

        it('interval points formula matches loss mapping', () => {
            const low = 500;
            const high = 2000;
            const t = 1000;
            const loss = logWinklerLoss(low, high, t)!;
            expect(intervalScore(low, high, t)).toBe(
                Math.max(0, Math.round(INTERVAL_MAX - INTERVAL_LOSS_SCALE * loss))
            );
        });
    });

    describe('pickRoundLeaderSlot', () => {
        it('picks higher total', () => {
            expect(
                pickRoundLeaderSlot([
                    { slotIndex: 0, row: { accuracy: 30, calibration: 4, intervalWinklerLoss: 3.61, total: 34 } },
                    { slotIndex: 1, row: { accuracy: 20, calibration: 10, intervalWinklerLoss: 2, total: 30 } }
                ])
            ).toBe(0);
        });

        it('breaks tied totals by accuracy', () => {
            expect(
                pickRoundLeaderSlot([
                    { slotIndex: 0, row: { accuracy: 30, calibration: 4, intervalWinklerLoss: 3.61, total: 34 } },
                    { slotIndex: 1, row: { accuracy: 34, calibration: 0, intervalWinklerLoss: 7.61, total: 34 } }
                ])
            ).toBe(1);
        });

        it('breaks remaining ties by lower slot index', () => {
            expect(
                pickRoundLeaderSlot([
                    { slotIndex: 1, row: { accuracy: 40, calibration: 10, intervalWinklerLoss: 1, total: 50 } },
                    { slotIndex: 0, row: { accuracy: 40, calibration: 10, intervalWinklerLoss: 1, total: 50 } }
                ])
            ).toBe(0);
        });
    });
});
