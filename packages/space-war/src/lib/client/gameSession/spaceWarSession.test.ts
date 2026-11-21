import { describe, expect, it } from 'vitest';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { energyShiftNotice, respawnProgressPercent } from '#lib/client/gameSession/spaceWarSession.js';

describe('respawnProgressPercent', () => {
    const delaySec = 3;
    const totalTicks = delaySec * SPACE_WAR_CONSTANTS.TICK_RATE_HZ;

    it('starts at 0 when just destroyed', () => {
        expect(respawnProgressPercent(totalTicks, delaySec)).toBe(0);
    });

    it('reaches 100 when timer expires', () => {
        expect(respawnProgressPercent(0, delaySec)).toBe(100);
    });

    it('reports midpoint progress at half delay', () => {
        expect(respawnProgressPercent(totalTicks / 2, delaySec)).toBe(50);
    });
});

describe('energyShiftNotice', () => {
    const half = SPACE_WAR_CONSTANTS.TOTAL_ENERGY_CAPACITY / 2;
    const floor = SPACE_WAR_CONSTANTS.TOTAL_ENERGY_CAPACITY * SPACE_WAR_CONSTANTS.POOL_CAPACITY_FLOOR_RATIO;
    const ship = (shiftEnergy: 'none' | 'toWeapon' | 'toShield', weaponCapacity = half, shieldCapacity = half) => ({
        control: { rotate: 'straight' as const, thrust: false, cloak: false, shiftEnergy },
        weaponCapacity,
        shieldCapacity
    });

    it('is silent when not shifting', () => {
        expect(energyShiftNotice(ship('none'))).toBeNull();
    });

    it('names the direction while shifting', () => {
        expect(energyShiftNotice(ship('toShield'))).toContain('Energy → Shield');
        expect(energyShiftNotice(ship('toWeapon'))).toContain('Shield → Energy');
    });

    it('is silent once the source pool is at its floor', () => {
        const total = SPACE_WAR_CONSTANTS.TOTAL_ENERGY_CAPACITY;
        expect(energyShiftNotice(ship('toShield', floor, total - floor))).toBeNull();
        expect(energyShiftNotice(ship('toWeapon', total - floor, floor))).toBeNull();
    });
});
