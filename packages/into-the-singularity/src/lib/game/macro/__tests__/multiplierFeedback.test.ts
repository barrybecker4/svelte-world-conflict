import { describe, expect, it } from 'vitest';
import { buildMultiplierEventLinesFromDeltas, type MultiplierDelta } from '../multiplierFeedback';

describe('buildMultiplierEventLinesFromDeltas', () => {
    it('joins tech category deltas on one line in tree order with labels and percents', () => {
        const deltas: MultiplierDelta[] = [
            {
                kind: 'tech_category',
                key: 'space',
                before: 1,
                after: 0.87,
                ratio: 0.87,
                signedPercent: -13
            },
            {
                kind: 'tech_category',
                key: 'ai',
                before: 1,
                after: 0.91,
                ratio: 0.91,
                signedPercent: -1.3
            }
        ];
        expect(buildMultiplierEventLinesFromDeltas(deltas)).toEqual([
            'AI tech progress (-1.3%), Space tech progress (-13.0%)'
        ]);
    });

    it('emits TAM, Global, and tech lines as separate compact rows when all present', () => {
        const deltas: MultiplierDelta[] = [
            {
                kind: 'tam',
                key: 'consumer_tech',
                before: 1,
                after: 1.05,
                ratio: 1.05,
                signedPercent: 5
            },
            {
                kind: 'tech_global',
                key: 'global',
                before: 1,
                after: 0.98,
                ratio: 0.98,
                signedPercent: -2
            },
            {
                kind: 'tech_category',
                key: 'robotics',
                before: 1,
                after: 0.9,
                ratio: 0.9,
                signedPercent: -10
            }
        ];
        expect(buildMultiplierEventLinesFromDeltas(deltas)).toEqual([
            'Consumer Technology TAM (+5.0%)',
            'Global tech progress (-2.0%)',
            'Robotics tech progress (-10.0%)'
        ]);
    });

    it('joins multiple TAM industry deltas on one line', () => {
        const deltas: MultiplierDelta[] = [
            {
                kind: 'tam',
                key: 'energy',
                before: 1,
                after: 0.95,
                ratio: 0.95,
                signedPercent: -5
            },
            {
                kind: 'tam',
                key: 'finance',
                before: 1,
                after: 1.02,
                ratio: 1.02,
                signedPercent: 2
            }
        ];
        expect(buildMultiplierEventLinesFromDeltas(deltas)).toEqual([
            'Energy TAM (-5.0%), Financial Services TAM (+2.0%)'
        ]);
    });
});
