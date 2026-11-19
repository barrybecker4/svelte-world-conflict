import { describe, expect, it } from 'vitest';
import { createPathBreak } from '#lib/game/simulation/geometry.js';
import { headingFromPath } from '#lib/game/rendering/snake/headingFromPath.js';

describe('headingFromPath', () => {
    it('returns atan2 from head toward the next body point', () => {
        const heading = headingFromPath(
            [
                { x: 10, y: 0 },
                { x: 0, y: 0 }
            ],
            99
        );
        expect(heading).toBeCloseTo(0);
    });

    it('uses fallback when path is empty or only breaks', () => {
        expect(headingFromPath([], 1.5)).toBe(1.5);
        expect(headingFromPath([createPathBreak()], 2.25)).toBe(2.25);
    });

    it('skips coincident points and keeps searching', () => {
        const heading = headingFromPath(
            [
                { x: 5, y: 5 },
                { x: 5, y: 5 },
                { x: 5, y: 0 }
            ],
            0
        );
        expect(heading).toBeCloseTo(Math.PI / 2);
    });

    it('does not face across a wrap break', () => {
        const heading = headingFromPath(
            [
                { x: 10, y: 100 },
                createPathBreak(),
                { x: 990, y: 100 }
            ],
            0.75
        );
        expect(heading).toBe(0.75);
    });

    it('starts after a leading break instead of treating index 1 as body', () => {
        const heading = headingFromPath(
            [
                createPathBreak(),
                { x: 20, y: 10 },
                { x: 10, y: 10 }
            ],
            0
        );
        expect(heading).toBeCloseTo(0);
    });
});
