import type { Company, GameState, Industry } from '$lib/game/types';
import { getMilestone } from '$lib/game/techTree/techTree';
import { prerequisitesMetForCompany } from '$lib/game/techTree/techTreePrerequisites';
import { INDUSTRY_MILESTONE_ORDER } from './milestones';

function milestonePrereqsMet(milestoneId: string, company: Company, macro: GameState['macro']): boolean {
    const milestone = getMilestone(milestoneId);
    if (!milestone) return false;
    return prerequisitesMetForCompany(milestone, company, macro);
}

function industryMilestoneIndex(industry: Industry, milestoneId: string): number {
    const order = INDUSTRY_MILESTONE_ORDER[industry] ?? [];
    const idx = order.indexOf(milestoneId);
    return idx === -1 ? 999 : idx;
}

/** Score for picking RD focus: urgent global races and finishing in-progress work. */
export function scoreMilestoneForRDFocus(milestoneId: string, company: Company): number {
    const milestone = getMilestone(milestoneId);
    if (!milestone) return Number.NEGATIVE_INFINITY;
    const companyProgress = company.techState.milestoneProgress.get(milestoneId) ?? 0;
    const globalG = milestone.globalProgress;
    const urgencyBonus = globalG >= 88 ? 40 : globalG >= 75 ? 15 : 0;
    return globalG * 0.6 + companyProgress * 0.35 + urgencyBonus;
}

export function getEligibleIndustryRDMilestones(company: Company, macro: GameState['macro']): string[] {
    const industryMilestones = INDUSTRY_MILESTONE_ORDER[company.industry] ?? [];
    const eligible: string[] = [];
    for (const id of industryMilestones) {
        if (company.techState.unlockedMilestones.includes(id)) continue;
        if (macro.achievedMilestones.includes(id)) continue;
        if (!milestonePrereqsMet(id, company, macro)) continue;
        eligible.push(id);
    }
    return eligible;
}

/** Pick best focus among pre-filtered eligible ids (race-aware scoring + industry order tie-break). */
export function pickBestRDMilestoneFromEligible(company: Company, eligible: string[]): string | null {
    if (eligible.length === 0) return null;
    if (eligible.length === 1) return eligible[0];
    let best = eligible[0];
    let bestScore = scoreMilestoneForRDFocus(best, company);
    for (let i = 1; i < eligible.length; i += 1) {
        const id = eligible[i];
        const s = scoreMilestoneForRDFocus(id, company);
        if (s > bestScore) {
            best = id;
            bestScore = s;
        } else if (Math.abs(s - bestScore) < 1e-9) {
            if (industryMilestoneIndex(company.industry, id) < industryMilestoneIndex(company.industry, best)) {
                best = id;
            }
        }
    }
    return best;
}

export function getNextRDMilestone(company: Company, achievedMilestones: string[]): string | null {
    const macro = { achievedMilestones } as GameState['macro'];
    const eligible = getEligibleIndustryRDMilestones(company, macro);
    return pickBestRDMilestoneFromEligible(company, eligible);
}

export function decideRDFocus(company: Company, macro: GameState['macro']): string | null {
    const eligible = getEligibleIndustryRDMilestones(company, macro);
    if (eligible.length === 0) {
        if (!macro.achievedMilestones.includes('agi')) {
            return 'agi';
        }
        return null;
    }
    return pickBestRDMilestoneFromEligible(company, eligible);
}
