import { describe, expect, it } from 'vitest';
import {
    formatCascadeDelay,
    getCascadePreviewDisplay
} from '$lib/game/events/cascadePreviewDisplay';
import type { BlackSwanEvent } from '$lib/game/types';

describe('formatCascadeDelay', () => {
    it('formats instant', () => {
        expect(formatCascadeDelay({ type: 'instant' })).toBe('soon');
    });
    it('formats months', () => {
        expect(formatCascadeDelay({ type: 'months', count: 1 })).toBe('in ~1 month');
        expect(formatCascadeDelay({ type: 'months', count: 3 })).toBe('in ~3 months');
    });
});

describe('getCascadePreviewDisplay', () => {
    it('returns null for undefined', () => {
        expect(getCascadePreviewDisplay(undefined)).toBeNull();
    });

    it('returns null when no cascade triggers', () => {
        const ev: BlackSwanEvent = {
            id: 'x',
            name: 'X',
            description: '',
            baseProbability: 0,
            severity: 1,
            duration: { type: 'instant' },
            primaryEffects: [],
            secondaryEffects: [],
            cascadeTriggers: []
        };
        expect(getCascadePreviewDisplay(ev)).toBeNull();
    });

    it('exclusive: three branches use normalized weights (alien_contact style)', () => {
        const ev = {
            id: 'alien_contact',
            name: 'Alien Contact',
            description: '',
            baseProbability: 0,
            severity: 5,
            duration: { type: 'years', count: 5 },
            primaryEffects: [],
            secondaryEffects: [],
            cascadeMode: 'exclusive' as const,
            cascadeTriggers: [
                { targetEvent: 'alien_collaboration', probability: 0.4, delay: { type: 'months', count: 3 } },
                { targetEvent: 'pandemic', probability: 0.2, delay: { type: 'months', count: 9 } },
                { targetEvent: 'alien_war', probability: 0.4, delay: { type: 'months', count: 6 } }
            ]
        } satisfies BlackSwanEvent;

        const preview = getCascadePreviewDisplay(ev);
        expect(preview).not.toBeNull();
        expect(preview!.mode).toBe('exclusive');
        expect(preview!.rows).toHaveLength(3);
        expect(preview!.rows[0].targetName).toBe('Alien Collaboration');
        expect(preview!.rows[0].barPercent).toBeCloseTo(40, 5);
        expect(preview!.rows[1].barPercent).toBeCloseTo(20, 5);
        expect(preview!.rows[2].barPercent).toBeCloseTo(40, 5);
        expect(preview!.rows[0].weightLabel).toMatch(/40%/);
        expect(preview!.rows[1].weightLabel).toMatch(/20%/);
    });

    it('independent: per-branch chance labels', () => {
        const ev = {
            id: 'flash_test',
            name: 'Flash',
            description: '',
            baseProbability: 0,
            severity: 3,
            duration: { type: 'instant' },
            primaryEffects: [],
            secondaryEffects: [],
            cascadeTriggers: [
                { targetEvent: 'financial_crisis', probability: 0.15, delay: { type: 'months', count: 1 } },
                { targetEvent: 'btc_quantum_proof', probability: 0.05, delay: { type: 'months', count: 6 } }
            ]
        } satisfies BlackSwanEvent;

        const preview = getCascadePreviewDisplay(ev);
        expect(preview!.mode).toBe('independent');
        expect(preview!.rows[0].weightLabel).toContain('15');
        expect(preview!.rows[1].weightLabel).toContain('5');
        expect(preview!.rows[0].barPercent).toBeCloseTo(15, 5);
        expect(preview!.rows[1].barPercent).toBeCloseTo(5, 5);
    });

    it('uses target id when target event missing from catalog', () => {
        const ev = {
            id: 'solo',
            name: 'Solo',
            description: '',
            baseProbability: 0,
            severity: 1,
            duration: { type: 'instant' },
            primaryEffects: [],
            secondaryEffects: [],
            cascadeMode: 'exclusive' as const,
            cascadeTriggers: [
                { targetEvent: 'not_a_real_event_id_12345', probability: 1, delay: { type: 'weeks', count: 2 } }
            ]
        } satisfies BlackSwanEvent;

        const preview = getCascadePreviewDisplay(ev);
        expect(preview!.rows[0].targetName).toBe('not_a_real_event_id_12345');
        expect(preview!.rows[0].delayLabel).toBe('in ~2 weeks');
    });

    it('returns null when exclusive weights sum to zero', () => {
        const ev = {
            id: 'bad',
            name: 'Bad',
            description: '',
            baseProbability: 0,
            severity: 1,
            duration: { type: 'instant' },
            primaryEffects: [],
            secondaryEffects: [],
            cascadeMode: 'exclusive' as const,
            cascadeTriggers: [{ targetEvent: 'pandemic', probability: 0, delay: { type: 'months', count: 1 } }]
        } satisfies BlackSwanEvent;

        expect(getCascadePreviewDisplay(ev)).toBeNull();
    });
});
