import { describe, expect, it } from 'vitest';
import {
    muzzleLengthWorld,
    muzzleOffsetLocal,
    muzzleWorldPosition
} from '$lib/game/simulation/combat/combatVisuals';

describe('muzzleOffsetLocal', () => {
    it('places tower / heavy tower muzzles well past the structure center', () => {
        expect(muzzleLengthWorld('tower')).toBeGreaterThan(10);
        expect(muzzleLengthWorld('heavyTower')).toBeGreaterThan(14);
        expect(muzzleOffsetLocal('tower').x).toBeGreaterThan(0);
    });

    it('rotates local muzzle offset by heading', () => {
        const atRight = muzzleWorldPosition(100, 200, 0, 'tower');
        expect(atRight.x).toBeGreaterThan(100);
        expect(atRight.y).toBeCloseTo(200 + muzzleOffsetLocal('tower').y, 5);

        const atUp = muzzleWorldPosition(100, 200, -Math.PI / 2, 'tower');
        expect(atUp.y).toBeLessThan(200);
    });
});
