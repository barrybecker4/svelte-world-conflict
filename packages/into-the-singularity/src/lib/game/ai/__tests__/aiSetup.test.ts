import { afterEach, describe, expect, it, vi } from 'vitest';
import { INDUSTRY_IDS, LOCATION_IDS, STARTING_TIER_IDS } from '#lib/game/constants/index.js';
import { getRandomAISetup } from '../aiSetup';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('getRandomAISetup', () => {
    it('uses the first available options when random is 0', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        const setup = getRandomAISetup('Atlas');
        expect(setup).toEqual({
            companyName: 'Atlas',
            industry: INDUSTRY_IDS[0],
            location: LOCATION_IDS[0],
            startingTier: STARTING_TIER_IDS[0]
        });
    });

    it('uses the last available options when random approaches 1', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.999999);
        const setup = getRandomAISetup('Atlas');
        expect(setup).toEqual({
            companyName: 'Atlas',
            industry: INDUSTRY_IDS[INDUSTRY_IDS.length - 1],
            location: LOCATION_IDS[LOCATION_IDS.length - 1],
            startingTier: STARTING_TIER_IDS[STARTING_TIER_IDS.length - 1]
        });
    });

    it('always returns ids that are present in the exported constants', () => {
        const setup = getRandomAISetup('Atlas');
        expect(INDUSTRY_IDS).toContain(setup.industry);
        expect(LOCATION_IDS).toContain(setup.location);
        expect(STARTING_TIER_IDS).toContain(setup.startingTier);
    });

    it('hard difficulty prefers stronger industries and medium-or-large tier when random is low', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        const setup = getRandomAISetup('Atlas', 'hard');
        expect(['ai_ml', 'semiconductors', 'biotech']).toContain(setup.industry);
        expect(['medium', 'large']).toContain(setup.startingTier);
    });
});
