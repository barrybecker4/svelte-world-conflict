import { describe, expect, it } from 'vitest';
import { NEUTRAL_TANK_CONTROL, isNeutralControl } from './tankControl';

describe('isNeutralControl', () => {
    it('returns true for neutral control', () => {
        expect(isNeutralControl(NEUTRAL_TANK_CONTROL)).toBe(true);
    });

    it('returns false when steer or thrust is active', () => {
        expect(isNeutralControl({ steer: 'left', thrust: 'parked' })).toBe(false);
        expect(isNeutralControl({ steer: 'straight', thrust: 'forwards' })).toBe(false);
    });
});
