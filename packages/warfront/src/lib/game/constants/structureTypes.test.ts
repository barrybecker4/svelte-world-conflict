import { describe, expect, it } from 'vitest';
import {
    STRUCTURE_TYPES,
    isStationaryArtillery,
    structureHasAimingTurret
} from '#lib/game/constants/structureTypes.js';

describe('stationary defense balance', () => {
    it('pins tower combat strength', () => {
        expect(STRUCTURE_TYPES.tower.maxHp).toBe(575);
        expect(STRUCTURE_TYPES.tower.weaponDamage).toBe(21);
        expect(STRUCTURE_TYPES.heavyTower.maxHp).toBe(1265);
        expect(STRUCTURE_TYPES.heavyTower.weaponDamage).toBe(48);
    });

    it('pins artillery weapon ranges', () => {
        expect(STRUCTURE_TYPES.artillery.weaponRange).toBe(550);
        expect(STRUCTURE_TYPES.heavyArtillery.weaponRange).toBe(1050);
    });

    it('classifies aiming turrets and stationary artillery', () => {
        for (const type of ['tower', 'heavyTower', 'artillery', 'heavyArtillery'] as const) {
            expect(structureHasAimingTurret(type)).toBe(true);
        }
        expect(isStationaryArtillery('artillery')).toBe(true);
        expect(isStationaryArtillery('heavyArtillery')).toBe(true);
        expect(isStationaryArtillery('tower')).toBe(false);
        expect(isStationaryArtillery('heavyTower')).toBe(false);
    });
});
