import { describe, expect, it } from 'vitest';
import { damageTier, spriteWorldScale } from '#lib/renderer/assets/spriteAssets.js';
import { collectArtUrls, UNIT_ART_IDS, STRUCTURE_ART_IDS } from '#lib/renderer/assets/assetManifest.js';

describe('damageTier', () => {
    it('maps hp ratios to mid/heavy overlays', () => {
        expect(damageTier(1)).toBe('none');
        expect(damageTier(0.66)).toBe('none');
        expect(damageTier(0.65)).toBe('mid');
        expect(damageTier(0.33)).toBe('mid');
        expect(damageTier(0.32)).toBe('heavy');
        expect(damageTier(0)).toBe('heavy');
    });
});

describe('spriteWorldScale', () => {
    it('fits texture width into collision radius', () => {
        expect(spriteWorldScale(11, 256)).toBeCloseTo((11 * 2.55) / 256);
    });
});

describe('collectArtUrls', () => {
    it('includes every unit and structure art variant', () => {
        const urls = collectArtUrls();
        for (const id of UNIT_ART_IDS) {
            expect(urls.some(u => u.includes(`/units/${id}.png`))).toBe(true);
            expect(urls.some(u => u.includes(`/units/${id}-accent.png`))).toBe(true);
        }
        for (const id of STRUCTURE_ART_IDS) {
            expect(urls.some(u => u.includes(`/structures/${id}.png`))).toBe(true);
        }
        expect(urls.some(u => u.includes('/fx/explosion-large.png'))).toBe(true);
        expect(urls.some(u => u.includes('/terrain/desert-ground.png'))).toBe(true);
        expect(urls.some(u => u.includes('/terrain/salt-ground.png'))).toBe(true);
    });
});
