import type { Company, MacroState } from '#lib/game/types.js';

export function getEffectiveMilestoneCount(company: Company): number {
    const effectiveMilestones = new Set(company.techState.unlockedMilestones);

    for (const patentId of company.techState.unlockedPatents ?? []) {
        effectiveMilestones.add(patentId);
    }

    const licensedMilestones = company.techState.licensedMilestones;
    if (licensedMilestones == null) {
        return effectiveMilestones.size;
    }

    for (const milestoneIds of licensedMilestones.values()) {
        for (const milestoneId of milestoneIds) {
            effectiveMilestones.add(milestoneId);
        }
    }

    return effectiveMilestones.size;
}

export function hasEffectiveMilestone(company: Company, milestoneId: string): boolean {
    if (company.techState.unlockedMilestones.includes(milestoneId)) {
        return true;
    }

    if (company.techState.unlockedPatents?.includes(milestoneId)) {
        return true;
    }

    const licensedMilestones = company.techState.licensedMilestones;
    if (licensedMilestones == null) {
        return false;
    }

    for (const milestoneIds of licensedMilestones.values()) {
        if (milestoneIds.includes(milestoneId)) {
            return true;
        }
    }

    return false;
}

export function calculateTechAdvantage(company: Company, macro: MacroState): number {
    let advantage = 0;

    for (const bonus of company.techState.firstMoverBonuses.values()) {
        advantage += bonus;
    }

    advantage += (company.techState.rdEfficiency - 1) * 0.2;

    const companyMilestones = getEffectiveMilestoneCount(company);
    const globalMilestones = macro.achievedMilestones.length;
    if (companyMilestones > globalMilestones) {
        advantage += 0.1 * (companyMilestones - globalMilestones);
    }

    return Math.min(1, Math.max(0, advantage));
}
