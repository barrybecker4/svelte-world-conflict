import { describe, expect, it } from 'vitest';
import { keysFirePressed, keysToTankControl } from '#lib/client/input/keysToTankControl.js';

describe('keysToTankControl', () => {
    it('maps movement keys to steer and thrust directions', () => {
        expect(keysToTankControl(new Set(['arrowleft']))).toEqual({ steer: 'left', thrust: 'parked' });
        expect(keysToTankControl(new Set(['a']))).toEqual({ steer: 'left', thrust: 'parked' });
        expect(keysToTankControl(new Set(['arrowright', 'd']))).toEqual({ steer: 'right', thrust: 'parked' });
        expect(keysToTankControl(new Set(['arrowup', 'w']))).toEqual({ steer: 'straight', thrust: 'forwards' });
        expect(keysToTankControl(new Set(['arrowdown', 's']))).toEqual({ steer: 'straight', thrust: 'backwards' });
    });

    it('returns neutral control when no keys held', () => {
        expect(keysToTankControl(new Set())).toEqual({ steer: 'straight', thrust: 'parked' });
    });

    it('detects fire key', () => {
        expect(keysFirePressed(new Set([' ']))).toBe(true);
        expect(keysFirePressed(new Set())).toBe(false);
    });
});
