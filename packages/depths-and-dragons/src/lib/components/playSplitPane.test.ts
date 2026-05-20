import { describe, expect, it } from 'vitest';
import { clampAsideWidth, MIN_ASIDE_WIDTH_PX } from './playSplitPane';

describe('clampAsideWidth', () => {
    it('clamps to min aside width', () => {
        expect(clampAsideWidth(1200, 100)).toBe(MIN_ASIDE_WIDTH_PX);
    });

    it('respects chat min width', () => {
        expect(clampAsideWidth(500, 400)).toBe(240);
    });

    it('caps at fraction and absolute max', () => {
        expect(clampAsideWidth(2000, 900)).toBe(720);
    });

    it('returns desired when in range', () => {
        expect(clampAsideWidth(1200, 400)).toBe(400);
    });
});
