import { describe, expect, it } from 'vitest';
import { clampWorldPoint, worldFromMinimapPoint } from '#lib/renderer/overview/minimapCoords.js';

describe('minimapCoords', () => {
    it('maps canvas points to world with stretch mapping', () => {
        expect(worldFromMinimapPoint(100, 50, 200, 200, 1000, 800)).toEqual({ x: 500, y: 200 });
    });

    it('clamps world points to arena bounds', () => {
        expect(clampWorldPoint(-10, 900, 1000, 800)).toEqual({ x: 0, y: 800 });
    });
});
