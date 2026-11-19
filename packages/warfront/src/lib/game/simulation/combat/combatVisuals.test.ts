import { describe, expect, it } from 'vitest';
import {
    muzzleLengthWorld,
    muzzleOffsetLocal,
    muzzleOffsetsLocal,
    muzzleWorldPosition,
    muzzleWorldPositions
} from '#lib/game/simulation/combat/combatVisuals.js';

describe('muzzleOffsetLocal', () => {
    it('places tower / heavy tower muzzles well past the structure center', () => {
        expect(muzzleLengthWorld('tower')).toBeGreaterThan(10);
        expect(muzzleLengthWorld('heavyTower')).toBeGreaterThan(14);
        expect(muzzleOffsetLocal('tower').x).toBeGreaterThan(0);
        // Isometric art: tip is above texture center (negative local y), not on +x alone.
        expect(muzzleOffsetLocal('tower').y).toBeLessThan(0);
    });

    it('rotates local muzzle offset by heading', () => {
        const atRight = muzzleWorldPosition(100, 200, 0, 'tower');
        expect(atRight.x).toBeGreaterThan(100);
        expect(atRight.y).toBeCloseTo(200 + muzzleOffsetLocal('tower').y, 5);

        const atUp = muzzleWorldPosition(100, 200, -Math.PI / 2, 'tower');
        expect(atUp.y).toBeLessThan(200);
    });

    it('gives the heavy tank twin barrel offsets', () => {
        const offsets = muzzleOffsetsLocal('heavyTank');
        expect(offsets).toHaveLength(2);
        expect(offsets[0]!.y).not.toBeCloseTo(offsets[1]!.y);

        const world = muzzleWorldPositions(0, 0, 0, 'heavyTank');
        expect(world).toHaveLength(2);
        expect(world[0]!.y).not.toBeCloseTo(world[1]!.y);
        expect(world[0]!.x).toBeCloseTo(world[1]!.x);
    });

    it('gives the heavy tower twin barrel offsets on the isometric tip', () => {
        const offsets = muzzleOffsetsLocal('heavyTower');
        expect(offsets).toHaveLength(2);
        expect(offsets[0]!.y).toBeLessThan(0);
        expect(offsets[1]!.y).toBeLessThan(0);
        // Must be far enough apart that dual kinetic tracers don't look like one shot.
        expect(Math.abs(offsets[0]!.y - offsets[1]!.y)).toBeGreaterThan(4);
    });
});
