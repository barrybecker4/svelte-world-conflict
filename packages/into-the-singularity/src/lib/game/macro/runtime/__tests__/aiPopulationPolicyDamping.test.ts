import { describe, expect, it } from 'vitest';
import { updateGlobalAIPopulation } from '../aiPopulation';
import { createMacroState } from '../../__tests__/helpers/macroTestUtils';
import { TECH_CATEGORIES } from '#lib/game/techTree/techTreeMilestonesTypes.js';

/**
 * The AI population curve (`1M × 10^(yearsSince2024/5)`) is a deterministic, player-independent
 * accelerator. Without policy damping, even a fully anti-tech world reached an almost-capped
 * `aiProductivityGain`, which feeds `aiFactor = 1 + 2.3 × aiProductivityGain` in the tech impulse
 * and swamped every other anti-tech lever (drag, climate floor, momentum scaling, etc.).
 *
 * These tests lock in the policy-aware damping so a regression that reintroduces the uncapped
 * accelerator fails fast.
 */
describe('aiProductivityGain policy damping', () => {
    function withTechMultipliers(value: number) {
        return Object.fromEntries(TECH_CATEGORIES.map(c => [c, value])) as Record<string, number>;
    }

    it('neutral policy leaves aiProductivityGain unchanged vs. baseline', () => {
        const year = 2040;
        const neutral = createMacroState({ techProgressMultiplier: withTechMultipliers(1.0) });
        updateGlobalAIPopulation(neutral, year);
        expect(neutral.aiProductivityGain).toBeGreaterThan(0.5);
    });

    it('strong anti-tech policy materially suppresses aiProductivityGain even with a huge AI population', () => {
        const year = 2040;
        const neutral = createMacroState({ techProgressMultiplier: withTechMultipliers(1.0) });
        const antiTech = createMacroState({
            techProgressMultiplier: withTechMultipliers(0.25)
        });
        updateGlobalAIPopulation(neutral, year);
        updateGlobalAIPopulation(antiTech, year);
        // Anti-tech world should end up with less than half the AI productivity of a neutral world.
        expect(antiTech.aiProductivityGain).toBeLessThan(neutral.aiProductivityGain * 0.5);
    });

    it('anti-tech AI category alone throttles aiProductivityGain vs. neutral', () => {
        const year = 2040;
        const neutral = createMacroState({ techProgressMultiplier: withTechMultipliers(1.0) });
        const mixedOnlyAI = createMacroState({
            techProgressMultiplier: { ...withTechMultipliers(1.0), ai: 0.25 }
        });
        updateGlobalAIPopulation(neutral, year);
        updateGlobalAIPopulation(mixedOnlyAI, year);
        expect(mixedOnlyAI.aiProductivityGain).toBeLessThan(neutral.aiProductivityGain * 0.75);
    });

    it('pro-tech policy provides a modest additional boost but respects the hard cap', () => {
        const year = 2040;
        const neutral = createMacroState({ techProgressMultiplier: withTechMultipliers(1.0) });
        const proTech = createMacroState({ techProgressMultiplier: withTechMultipliers(1.9) });
        updateGlobalAIPopulation(neutral, year);
        updateGlobalAIPopulation(proTech, year);
        // Pro-tech should be >= neutral, and still never exceed the regime cap (1.0 with no AGI).
        expect(proTech.aiProductivityGain).toBeGreaterThanOrEqual(neutral.aiProductivityGain);
        expect(proTech.aiProductivityGain).toBeLessThanOrEqual(1.0);
    });

    it('structured AI milestone bonus is also subject to policy scaling', () => {
        const year = 2028;
        const neutral = createMacroState({
            achievedMilestones: ['proto_agi', 'agi'],
            techProgressMultiplier: withTechMultipliers(1.0)
        });
        const antiTech = createMacroState({
            achievedMilestones: ['proto_agi', 'agi'],
            techProgressMultiplier: withTechMultipliers(0.25)
        });
        updateGlobalAIPopulation(neutral, year);
        updateGlobalAIPopulation(antiTech, year);
        expect(antiTech.aiProductivityGain).toBeLessThan(neutral.aiProductivityGain * 0.6);
    });
});
