import { describe, expect, it } from 'vitest';
import { keysToShipControl, keysFirePhaser, keysFirePhoton, keysHyperspace } from '#lib/client/input/keysToShipControl.js';

describe('keysToShipControl', () => {
    it('maps QWERTY controls', () => {
        const keys = new Set(['a', 's', 'w', 'z']);
        expect(keysToShipControl(keys)).toEqual({
            rotate: 'left',
            thrust: true,
            cloak: true,
            shiftEnergy: 'toWeapon'
        });
    });

    it('maps arrow key alternatives', () => {
        expect(keysToShipControl(new Set(['arrowleft', 'arrowup']))).toEqual({
            rotate: 'left',
            thrust: true,
            cloak: false,
            shiftEnergy: 'none'
        });
        expect(keysToShipControl(new Set(['arrowright']))).toMatchObject({ rotate: 'right' });
    });

    it('detects fire and hyperspace keys', () => {
        expect(keysFirePhaser(new Set(['q']))).toBe(true);
        expect(keysFirePhaser(new Set(['arrowdown']))).toBe(true);
        expect(keysFirePhoton(new Set(['e']))).toBe(true);
        expect(keysFirePhoton(new Set([' ']))).toBe(true);
        expect(keysHyperspace(new Set(['x']))).toBe(true);
        expect(keysHyperspace(new Set(['escape']))).toBe(false);
    });
});
