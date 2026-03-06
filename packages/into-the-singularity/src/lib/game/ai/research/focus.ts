import type { Company, GameState } from '$lib/game/types';
import { INDUSTRY_MILESTONE_ORDER } from './milestones';

export function getNextRDMilestone(
    company: Company,
    achievedMilestones: string[]
): string | null {
    const industryMilestones = INDUSTRY_MILESTONE_ORDER[company.industry] ?? [];

    for (const milestone of industryMilestones) {
        const hasMilestone = company.techState.unlockedMilestones.includes(milestone);
        if (hasMilestone) continue;
        if (achievedMilestones.includes(milestone)) continue;
        return milestone;
    }

    return null;
}

export function decideRDFocus(company: Company, macro: GameState['macro']): string | null {
    const nextIndustryMilestone = getNextRDMilestone(company, macro.achievedMilestones);
    if (nextIndustryMilestone != null) return nextIndustryMilestone;
    if (!macro.achievedMilestones.includes('agi')) return 'agi';
    return null;
}
