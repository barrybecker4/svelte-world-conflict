import { describe, expect, it } from 'vitest';
import { PACKAGE_NAME, SeededRandom, toyHash } from './index';

describe('q-day core exports', () => {
    it('exports package name and primitives', () => {
        expect(PACKAGE_NAME).toBe('q-day');
        expect(toyHash(4, 'x')).toBeGreaterThanOrEqual(0);
        expect(new SeededRandom(1).next()).toBeGreaterThanOrEqual(0);
    });
});
