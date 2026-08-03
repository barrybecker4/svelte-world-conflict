import { describe, expect, it } from 'vitest';
import { snapGameplaySetting, TANK_BATTLE_CONSTANTS } from './gameConstants';

describe('GAMEPLAY_SETTINGS ranges', () => {
    it('aligns each range so min + n*step can reach max', () => {
        for (const range of Object.values(TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS)) {
            expect((range.max - range.min) % range.step).toBe(0);
            expect(snapGameplaySetting(range.max, range)).toBe(range.max);
            expect(snapGameplaySetting(range.min, range)).toBe(range.min);
        }
    });

    it('snaps the old bullet-speed slider ceiling (47) onto the grid', () => {
        const range = TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS.BULLET_SPEED;
        expect(snapGameplaySetting(47, range)).toBe(45);
        expect(snapGameplaySetting(50, range)).toBe(50);
    });
});
