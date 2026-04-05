import type { Company, MacroState } from '../types';
import type { TechMilestone } from './techTreeMilestonesTypes';

export function prerequisitesMetForMacro(milestone: TechMilestone, macro: MacroState): boolean {
    return milestone.prerequisites.every(p => macro.achievedMilestones.includes(p));
}

export function prerequisitesMetForCompany(milestone: TechMilestone, company: Company, macro: MacroState): boolean {
    return milestone.prerequisites.every(
        p => company.techState.unlockedMilestones.includes(p) || macro.achievedMilestones.includes(p)
    );
}
