import { describe, it, expect } from 'vitest';
import { adjustmentStep, logisticStep } from '../odeHelpers';

describe('logisticStep', () => {
    it('keeps value in [0, L]', () => {
        const L = 100;
        expect(logisticStep(0, 0.01, L, 1)).toBe(0);
        expect(logisticStep(L, 0.01, L, 1)).toBe(L);
        expect(logisticStep(-1, 0.01, L, 1)).toBe(0);
        expect(logisticStep(150, 0.01, L, 1)).toBe(L);
    });

    it('increases when 0 < A < L and k > 0', () => {
        const A = 20;
        const next = logisticStep(A, 0.01, 100, 1);
        expect(next).toBeGreaterThan(A);
        expect(next).toBeLessThanOrEqual(100);
    });

    it('approaches L over many steps for constant k', () => {
        const k = 0.02;
        const L = 100;
        let A = 5;
        for (let i = 0; i < 500; i++) {
            A = logisticStep(A, k, L, 1);
        }
        expect(A).toBeGreaterThan(99);
        expect(A).toBeLessThanOrEqual(L);
    });

    it('growth tapers near ceiling (S-curve): mid-range grows faster than near L', () => {
        const k = 0.01;
        const L = 100;
        const deltaMid = logisticStep(50, k, L, 1) - 50;
        const deltaNearTop = logisticStep(95, k, L, 1) - 95;
        expect(deltaMid).toBeGreaterThan(deltaNearTop);
    });

    it('returns A when L <= 0', () => {
        expect(logisticStep(50, 0.01, 0, 1)).toBe(50);
        expect(logisticStep(50, 0.01, -10, 1)).toBe(50);
    });
});

describe('adjustmentStep', () => {
    it('moves x toward xTarget', () => {
        expect(adjustmentStep(0, 1, 0.2, 1)).toBe(0.2);
        expect(adjustmentStep(1, 0, 0.2, 1)).toBe(0.8);
    });

    it('converges toward target over many steps', () => {
        const target = 0.05;
        const lambda = 0.15;
        let x = 0.08;
        for (let i = 0; i < 50; i++) {
            x = adjustmentStep(x, target, lambda, 1);
        }
        expect(Math.abs(x - target)).toBeLessThan(0.001);
    });

    it('with dt=0 leaves x unchanged', () => {
        expect(adjustmentStep(0.5, 0.8, 0.2, 0)).toBe(0.5);
    });

    it('with lambda=0 leaves x unchanged', () => {
        expect(adjustmentStep(0.5, 0.8, 0, 1)).toBe(0.5);
    });

    it('when x equals xTarget returns same value', () => {
        expect(adjustmentStep(0.05, 0.05, 0.2, 1)).toBe(0.05);
    });
});
