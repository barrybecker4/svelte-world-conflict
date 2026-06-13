import { describe, expect, it } from 'vitest';
import { NEUTRAL_TANK_INPUT, isNeutralTankInput } from './tankInput';

describe('isNeutralTankInput', () => {
    it('returns true for neutral input', () => {
        expect(isNeutralTankInput(NEUTRAL_TANK_INPUT)).toBe(true);
    });

    it('returns false when any control is active', () => {
        expect(isNeutralTankInput({ ...NEUTRAL_TANK_INPUT, fire: true })).toBe(false);
        expect(isNeutralTankInput({ ...NEUTRAL_TANK_INPUT, rotateLeft: true })).toBe(false);
        expect(isNeutralTankInput({ ...NEUTRAL_TANK_INPUT, thrustForward: true })).toBe(false);
    });
});
