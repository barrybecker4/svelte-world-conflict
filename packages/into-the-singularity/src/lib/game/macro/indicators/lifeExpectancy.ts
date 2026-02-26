import type { MacroState } from '../../types';

const LIFE_EXPECTANCY_WITH_IMMORTALITY = 500;
const LIFE_EXPECTANCY_UNIVERSAL_EXTENSION = 3000;

function hasUniversalExtension(macro: MacroState): boolean {
    const decisions = macro.policyDecisions;
    if (!decisions) return false;
    const decision = decisions.get('life_extension_available_for_all');
    return decision?.outcome === 'yes';
}

export function getEffectiveLifeExpectancy(macro: MacroState): number {
    const base = macro.lifeExpectancy;
    const hasImmortality = macro.achievedMilestones.includes('immortality');
    if (hasImmortality && hasUniversalExtension(macro)) {
        return base + LIFE_EXPECTANCY_UNIVERSAL_EXTENSION;
    }
    if (hasImmortality) return base + LIFE_EXPECTANCY_WITH_IMMORTALITY;
    return base;
}
