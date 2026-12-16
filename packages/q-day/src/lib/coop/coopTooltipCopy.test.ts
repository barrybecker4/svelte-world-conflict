import { describe, expect, it } from 'vitest';
import {
    ARCHETYPE_TIPS,
    EXPOSURE_BADGE_TIP,
    METER_TIPS,
    ROLE_TIPS,
    SCHEME_TIPS,
    walletTip
} from './coopTooltipCopy.js';

describe('coopTooltipCopy', () => {
    it('covers every scheme, archetype, role, and meter', () => {
        expect(Object.keys(SCHEME_TIPS).sort()).toEqual(['falcon', 'ml-dsa', 'schnorr', 'shrincs', 'slh-dsa'].sort());
        expect(Object.keys(ARCHETYPE_TIPS)).toHaveLength(5);
        expect(Object.keys(ROLE_TIPS)).toHaveLength(4);
        expect(METER_TIPS.epoch.length).toBeGreaterThan(10);
        expect(METER_TIPS.quantum.length).toBeGreaterThan(10);
        expect(METER_TIPS.difficulty.length).toBeGreaterThan(10);
        expect(METER_TIPS.migrations.length).toBeGreaterThan(10);
    });

    it('explains real exposure vs the toy Q≥ badge', () => {
        expect(EXPOSURE_BADGE_TIP).toMatch(/Shor/i);
        expect(EXPOSURE_BADGE_TIP).toMatch(/public key/i);
        expect(EXPOSURE_BADGE_TIP).toMatch(/toy model/i);
        expect(SCHEME_TIPS.falcon).toMatch(/FIPS 206 pending/);
        expect(SCHEME_TIPS.falcon).toMatch(/FN-DSA/);
        expect(SCHEME_TIPS.shrincs).toMatch(/5,777/);
        expect(SCHEME_TIPS['slh-dsa']).toMatch(/SLH-DSA-128s/);
        expect(SCHEME_TIPS['slh-dsa']).toMatch(/SPHINCS\+/);
        expect(SCHEME_TIPS['ml-dsa']).toMatch(/ML-DSA-44/);
        expect(SCHEME_TIPS['ml-dsa']).toMatch(/Dilithium/);
    });

    it('walletTip mentions migrate state', () => {
        expect(walletTip('cold-vault', 55, false)).toMatch(/Not migrated/);
        expect(walletTip('cold-vault', 55, true)).toMatch(/Already migrated/);
        expect(walletTip('cold-vault', 55, false, true)).toMatch(/Planned only/);
        expect(walletTip('lightning', 48, false)).toMatch(/48/);
    });
});
