import { describe, expect, it } from 'vitest';
import { keysToShipControl, keysFirePhaser, keysHyperspace } from '$lib/client/input/keysToShipControl';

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

    it('detects fire and hyperspace keys', () => {
        expect(keysFirePhaser(new Set(['q']))).toBe(true);
        expect(keysHyperspace(new Set(['x']))).toBe(true);
    });
});
