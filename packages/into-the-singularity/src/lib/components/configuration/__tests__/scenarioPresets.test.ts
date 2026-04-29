import { describe, expect, it } from 'vitest';
import { applyScenarioPreset, SCENARIO_OPTIONS } from '../scenarioPresets';

describe('scenarioPresets', () => {
    it('exposes expected scenario options', () => {
        expect(SCENARIO_OPTIONS.map((scenario) => scenario.label)).toEqual([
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
        expect(setup.playerSlots.filter((slot) => slot.type === 'AI')).toHaveLength(7);
        expect(
            setup.playerSlots.some(
                (slot) => slot.type === 'AI' && slot.aiCompanyPreset === 'google' && slot.difficulty === 'medium'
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

        expect(setup.playerSlots.slice(0, 5).map((slot) => slot.type)).toEqual(['Set', 'Open', 'Open', 'Open', 'Open']);
        expect(setup.playerSlots.filter((slot) => slot.type === 'AI')).toHaveLength(9);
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
        expect(
            setup.playerSlots.some((slot) => slot.type === 'AI' && slot.aiCompanyPreset === 'strategy')
        ).toBe(false);
    });

    it('applies pro-crypto with random non-shenzhen location', () => {
        const withFirst = applyScenarioPreset({
            scenarioId: 'pro_crypto',
            humanPlayerCount: 1,
            companyName: 'Alpha',
            defaultLocation: 'san_francisco',
            random: () => 0
        });
        const withLast = applyScenarioPreset({
            scenarioId: 'pro_crypto',
            humanPlayerCount: 1,
            companyName: 'Alpha',
            defaultLocation: 'san_francisco',
            random: () => 0.999999
        });

        expect(withFirst.selectedLocation).toBe('san_francisco');
        expect(withLast.selectedLocation).toBe('dubai');
        expect(withFirst.selectedLocation).not.toBe('shenzhen');
        expect(withLast.selectedLocation).not.toBe('shenzhen');
        expect(withFirst.policyScenario).toBe('pro-crypto');
        expect(withFirst.btcPassiveAdoptionDailyK).toBe(0.005);
    });

    it('uses configured ids for random industry/location selection', () => {
        const withFirst = applyScenarioPreset({
            scenarioId: 'standard_hard',
            humanPlayerCount: 1,
            companyName: 'Alpha',
            defaultLocation: 'san_francisco',
            random: () => 0
        });
        const withLast = applyScenarioPreset({
            scenarioId: 'standard_hard',
            humanPlayerCount: 1,
            companyName: 'Alpha',
            defaultLocation: 'san_francisco',
            random: () => 0.999999
        });

        expect(withFirst.selectedIndustry).toBe('ai_ml');
        expect(withFirst.selectedLocation).toBe('san_francisco');
        expect(withLast.selectedIndustry).toBe('defense');
        expect(withLast.selectedLocation).toBe('dubai');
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
            (slot) => slot.type === 'AI' && slot.difficulty === 'hard' && !slot.aiCompanyPreset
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
                (slot) => slot.type === 'AI' && slot.aiCompanyPreset === 'google' && slot.difficulty === 'hard'
            )
        ).toBe(true);
    });
});
