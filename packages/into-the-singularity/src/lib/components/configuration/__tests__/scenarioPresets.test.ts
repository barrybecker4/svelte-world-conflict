import { describe, expect, it } from 'vitest';
import { INDUSTRY_IDS, LOCATION_IDS } from '#lib/game/constants/index.js';
import type { Industry, Location } from '#lib/game/types.js';
import { applyScenarioPreset, SCENARIO_OPTIONS } from '../scenarioPresets';

/** Matches `randomChoice` in `scenarioPresets.ts`; keeps expectations stable when `LOCATION_IDS` / `INDUSTRY_IDS` order changes */
function pseudoRandomPick<T>(items: readonly T[], random: () => number): T {
    const index = Math.floor(random() * items.length);
    return items[Math.max(0, Math.min(items.length - 1, index))];
}

function industrialAndLocationPick(
    locationMode: 'random' | 'random_excluding_shenzhen',
    random: () => number
): { industry: Industry; location: Location } {
    const industry = pseudoRandomPick(INDUSTRY_IDS, random);
    const candidates =
        locationMode === 'random_excluding_shenzhen'
            ? LOCATION_IDS.filter(location => location !== 'shenzhen')
            : LOCATION_IDS;
    const location = pseudoRandomPick(candidates, random);
    return { industry, location };
}

describe('scenarioPresets', () => {
    it('exposes expected scenario options', () => {
        expect(SCENARIO_OPTIONS.map(scenario => scenario.label)).toEqual([
            'Standard game - easy',
            'Standard game - hard',
            'Slow technology',
            'Fast technology',
            'Anti crypto',
            'Pro-crypto',
            'A volatile dangerous world',
            'Dystopian nightmare'
        ]);
    });

    it('applies standard easy overrides with defaults for unspecified values', () => {
        const setup = applyScenarioPreset({
            scenarioId: 'standard_easy',
            humanPlayerCount: 1,
            companyName: 'My Company',
            defaultLocation: 'san_francisco',
            random: () => 0
        });

        expect(setup.selectedTier).toBe('medium');
        expect(setup.policyVoteTimeoutMs).toBe(5 * 60 * 1000);
        expect(setup.blackSwanMultiplier).toBe(0.8);
        expect(setup.btcPassiveAdoptionDailyK).toBe(0.0003);
        expect(setup.inflationVolatilityMultiplier).toBe(1);
        expect(setup.negativeOutcomeBias).toBe(1);
        expect(setup.policyScenario).toBeUndefined();

        expect(setup.playerSlots[0]).toMatchObject({ slotIndex: 0, type: 'Set', name: 'My Company' });
        expect(setup.playerSlots.filter(slot => slot.type === 'AI')).toHaveLength(7);
        expect(
            setup.playerSlots.some(
                slot => slot.type === 'AI' && slot.aiCompanyPreset === 'google' && slot.difficulty === 'medium'
            )
        ).toBe(true);
    });

    it('maps human player count to open slots before adding scenario AIs', () => {
        const setup = applyScenarioPreset({
            scenarioId: 'fast_technology',
            humanPlayerCount: 5,
            companyName: 'Alpha',
            defaultLocation: 'san_francisco',
            random: () => 0
        });

        expect(setup.playerSlots.slice(0, 5).map(slot => slot.type)).toEqual(['Set', 'Open', 'Open', 'Open', 'Open']);
        expect(setup.playerSlots.filter(slot => slot.type === 'AI')).toHaveLength(9);
    });

    it('applies anti-crypto fixed values', () => {
        const setup = applyScenarioPreset({
            scenarioId: 'anti_crypto',
            humanPlayerCount: 2,
            companyName: 'Alpha',
            defaultLocation: 'london',
            random: () => 0
        });

        expect(setup.selectedLocation).toBe('shenzhen');
        expect(setup.policyScenario).toBe('anti-crypto');
        expect(setup.btcPassiveAdoptionDailyK).toBe(0.0001);
        expect(setup.playerSlots.some(slot => slot.type === 'AI' && slot.aiCompanyPreset === 'strategy')).toBe(false);
    });

    it('applies pro-crypto with random non-shenzhen location', () => {
        const r0 = () => 0;
        const rHigh = () => 0.999999;
        const expectedFirst = industrialAndLocationPick('random_excluding_shenzhen', r0);
        const expectedLast = industrialAndLocationPick('random_excluding_shenzhen', rHigh);
        const withFirst = applyScenarioPreset({
            scenarioId: 'pro_crypto',
            humanPlayerCount: 1,
            companyName: 'Alpha',
            defaultLocation: 'san_francisco',
            random: r0
        });
        const withLast = applyScenarioPreset({
            scenarioId: 'pro_crypto',
            humanPlayerCount: 1,
            companyName: 'Alpha',
            defaultLocation: 'san_francisco',
            random: rHigh
        });

        expect(withFirst.selectedIndustry).toBe(expectedFirst.industry);
        expect(withFirst.selectedLocation).toBe(expectedFirst.location);
        expect(withLast.selectedIndustry).toBe(expectedLast.industry);
        expect(withLast.selectedLocation).toBe(expectedLast.location);
        expect(withFirst.selectedLocation).not.toBe('shenzhen');
        expect(withLast.selectedLocation).not.toBe('shenzhen');
        expect(withFirst.policyScenario).toBe('pro-crypto');
        expect(withFirst.btcPassiveAdoptionDailyK).toBe(0.005);
    });

    it('uses configured ids for random industry/location selection', () => {
        const r0 = () => 0;
        const rHigh = () => 0.999999;
        const expectedFirst = industrialAndLocationPick('random', r0);
        const expectedLast = industrialAndLocationPick('random', rHigh);
        const withFirst = applyScenarioPreset({
            scenarioId: 'standard_hard',
            humanPlayerCount: 1,
            companyName: 'Alpha',
            defaultLocation: 'san_francisco',
            random: r0
        });
        const withLast = applyScenarioPreset({
            scenarioId: 'standard_hard',
            humanPlayerCount: 1,
            companyName: 'Alpha',
            defaultLocation: 'san_francisco',
            random: rHigh
        });

        expect(withFirst.selectedIndustry).toBe(expectedFirst.industry);
        expect(withFirst.selectedLocation).toBe(expectedFirst.location);
        expect(withLast.selectedIndustry).toBe(expectedLast.industry);
        expect(withLast.selectedLocation).toBe(expectedLast.location);
    });

    it('includes duplicate hard trio in dystopian nightmare', () => {
        const setup = applyScenarioPreset({
            scenarioId: 'dystopian_nightmare',
            humanPlayerCount: 1,
            companyName: 'Alpha',
            defaultLocation: 'san_francisco',
            random: () => 0
        });

        const hardStandardCount = setup.playerSlots.filter(
            slot => slot.type === 'AI' && slot.difficulty === 'hard' && !slot.aiCompanyPreset
        ).length;
        expect(hardStandardCount).toBe(6);
        expect(setup.policyVoteTimeoutMs).toBe(30_000);
        expect(setup.blackSwanMultiplier).toBe(5);
        expect(setup.negativeOutcomeBias).toBe(10);
        expect(setup.inflationVolatilityMultiplier).toBe(2);
    });

    it('ensures non-easy scenarios include hard google anchor AI', () => {
        const setup = applyScenarioPreset({
            scenarioId: 'standard_hard',
            humanPlayerCount: 1,
            companyName: 'Alpha',
            defaultLocation: 'san_francisco',
            random: () => 0
        });
        expect(
            setup.playerSlots.some(
                slot => slot.type === 'AI' && slot.aiCompanyPreset === 'google' && slot.difficulty === 'hard'
            )
        ).toBe(true);
    });
});
