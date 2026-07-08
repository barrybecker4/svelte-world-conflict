import { describe, expect, it } from 'vitest';
import { calculateEnvelope, getEnvelopeDuration } from './envelopeUtils';

const params = {
    attackTime: 0.1,
    decayTime: 0.1,
    sustainTime: 0.2,
    releaseTime: 0.1,
    sustainLevel: 0.5
};

describe('getEnvelopeDuration', () => {
    it('sums all ADSR phases', () => {
        expect(getEnvelopeDuration(params)).toBeCloseTo(0.5);
    });
});

describe('calculateEnvelope', () => {
    it('ramps up during attack', () => {
        expect(calculateEnvelope(0, params)).toBe(0);
        expect(calculateEnvelope(0.05, params)).toBeCloseTo(0.5);
        expect(calculateEnvelope(0.1, params)).toBeCloseTo(1);
    });

    it('decays to sustain level', () => {
        expect(calculateEnvelope(0.15, params)).toBeCloseTo(0.75);
        expect(calculateEnvelope(0.2, params)).toBeCloseTo(0.5);
    });

    it('holds sustain level', () => {
        expect(calculateEnvelope(0.3, params)).toBeCloseTo(0.5);
    });

    it('releases to zero', () => {
        expect(calculateEnvelope(0.5, params)).toBeCloseTo(0);
    });

    it('clamps release at zero past envelope end', () => {
        expect(calculateEnvelope(1, params)).toBe(0);
    });
});
