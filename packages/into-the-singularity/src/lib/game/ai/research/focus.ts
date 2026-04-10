import type { AiDifficulty, Company, GameState, Industry } from '$lib/game/types';
import { getMilestone } from '$lib/game/techTree/techTree';
import { prerequisitesMetForCompany } from '$lib/game/techTree/techTreePrerequisites';
import { computeNetWorthStanding } from '../shared/context';
import { INDUSTRY_MILESTONE_ORDER } from './milestones';

export interface RDFocusScoringContext {
    difficulty: AiDifficulty;
    netWorthRank: number;
    activeCompanyCount: number;
}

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

const HARD_TRAILING_GLOBAL_WEIGHT = 0.12;
const AI_ML_PATH_BONUS_PER_STEP = 0.9;

/** Score for picking RD focus: urgent global races and finishing in-progress work. */
export function scoreMilestoneForRDFocus(
    milestoneId: string,
    company: Company,
    context?: RDFocusScoringContext
): number {
    const milestone = getMilestone(milestoneId);
    if (!milestone) return Number.NEGATIVE_INFINITY;
    const companyProgress = company.techState.milestoneProgress.get(milestoneId) ?? 0;
    const globalG = milestone.globalProgress;
    const urgencyBonus = globalG >= 88 ? 40 : globalG >= 75 ? 15 : 0;
    let score = globalG * 0.6 + companyProgress * 0.35 + urgencyBonus;

    if (
        context?.difficulty === 'hard' &&
        context.activeCompanyCount > 1 &&
        context.netWorthRank > 1
    ) {
        score += globalG * HARD_TRAILING_GLOBAL_WEIGHT;
    }

    if (
        context?.difficulty === 'hard' &&
        company.industry === 'ai_ml' &&
        context.activeCompanyCount > 1
    ) {
        const order = INDUSTRY_MILESTONE_ORDER.ai_ml ?? [];
        const idx = order.indexOf(milestoneId);
        if (idx >= 0) {
            score += idx * AI_ML_PATH_BONUS_PER_STEP;
        }
    }

    return score;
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
export function pickBestRDMilestoneFromEligible(
    company: Company,
    eligible: string[],
    context?: RDFocusScoringContext
): string | null {
    if (eligible.length === 0) return null;
    if (eligible.length === 1) return eligible[0];
    let best = eligible[0];
    let bestScore = scoreMilestoneForRDFocus(best, company, context);
    for (let i = 1; i < eligible.length; i += 1) {
        const id = eligible[i];
        const s = scoreMilestoneForRDFocus(id, company, context);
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

export function decideRDFocus(company: Company, state: GameState, difficulty: AiDifficulty): string | null {
    const macro = state.macro;
    const eligible = getEligibleIndustryRDMilestones(company, macro);
    if (eligible.length === 0) {
        if (!macro.achievedMilestones.includes('agi')) {
            return 'agi';
        }
        return null;
    }
    const standing = computeNetWorthStanding(company, state);
    const scoringContext: RDFocusScoringContext = {
        difficulty,
        netWorthRank: standing.netWorthRank,
        activeCompanyCount: standing.activeCompanyCount
    };
    return pickBestRDMilestoneFromEligible(company, eligible, scoringContext);
}
