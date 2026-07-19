import { describe, expect, it } from 'vitest';
import {
    EXTRACTION_UPGRADE_MULTIPLIER,
    POWER_UPGRADE_MULTIPLIER,
    economyUpgradeForStructure,
    isEconomyUpgradeActive,
    researchCompleteToast
} from '$lib/game/constants/researchProjects';

describe('economy research helpers', () => {
    it('maps extractors and power plants to their upgrades', () => {
        expect(economyUpgradeForStructure('extractor')).toBe('improvedExtraction');
        expect(economyUpgradeForStructure('powerPlant')).toBe('efficientPower');
        expect(economyUpgradeForStructure('factory')).toBeNull();
    });

    it('detects unlocked economy upgrades', () => {
        expect(isEconomyUpgradeActive([], 'extractor')).toBe(false);
        expect(isEconomyUpgradeActive(['improvedExtraction'], 'extractor')).toBe(true);
        expect(isEconomyUpgradeActive(new Set(['efficientPower']), 'powerPlant')).toBe(true);
        expect(isEconomyUpgradeActive(['improvedExtraction'], 'powerPlant')).toBe(false);
    });

    it('uses 1.5x income multipliers', () => {
        expect(EXTRACTION_UPGRADE_MULTIPLIER).toBe(1.5);
        expect(POWER_UPGRADE_MULTIPLIER).toBe(1.5);
    });

    it('builds research-complete toast copy from project defs', () => {
        expect(researchCompleteToast('improvedExtraction')).toEqual({
            title: 'Improved Extraction complete',
            message: 'Mass extractors produce 50% more mass.'
        });
        expect(researchCompleteToast('efficientPower').title).toBe('Efficient Power complete');
    });
});
