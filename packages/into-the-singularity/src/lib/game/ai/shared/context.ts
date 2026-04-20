import type { AiDifficulty, AiStance, Company, GameState } from '$lib/game/types';
import { normalizeAiStance } from '$lib/game/constants';

export interface AIDecisionContext {
    company: Company;
    macro: GameState['macro'];
    gameYear: number;
    difficulty: AiDifficulty;
    stance: AiStance;
    currentDate?: Date;
    /** 1 = highest net worth among active companies */
    netWorthRank: number;
    activeCompanyCount: number;
    leaderNetWorth: number;
    netWorthGapToLeader: number;
}

export function computeNetWorthStanding(
    company: Company,
    state: GameState
): {
    netWorthRank: number;
    activeCompanyCount: number;
    leaderNetWorth: number;
    netWorthGapToLeader: number;
} {
    const active = [...state.companies.values()].filter(c => c.status === 'active');
    const sorted = [...active].sort((a, b) => (b.netWorth ?? 0) - (a.netWorth ?? 0));
    const leaderNetWorth = sorted.length > 0 ? (sorted[0].netWorth ?? 0) : 0;
    let netWorthRank = sorted.length + 1;
    for (let i = 0; i < sorted.length; i += 1) {
        if (sorted[i].id === company.id) {
            netWorthRank = i + 1;
            break;
        }
    }
    const own = company.netWorth ?? 0;
    const netWorthGapToLeader = Math.max(0, leaderNetWorth - own);
    return {
        netWorthRank,
        activeCompanyCount: active.length,
        leaderNetWorth,
        netWorthGapToLeader
    };
}

/** Asset-mix curve for weekly market orders (independent of difficulty). */
export function investmentProfileForStance(stance: AiStance): 'easy' | 'medium' | 'hard' {
    if (stance === 'rd_racer') return 'easy';
    if (stance === 'diversified') return 'medium';
    return 'hard';
}

/** Strong BTC caps, reservation, and starter paths (stance or hard difficulty). */
export function usesHardBitcoinInvestmentRules(context: AIDecisionContext): boolean {
    return context.difficulty === 'hard' || context.stance === 'maximalist';
}

/** Hard difficulty + maximalist stance: aggressive BTC and lean RD/marketing budgets. */
export function isHardMaximalist(context: AIDecisionContext): boolean {
    return context.difficulty === 'hard' && context.stance === 'maximalist';
}

export function buildAIDecisionContext(
    company: Company,
    state: GameState,
    difficulty: AiDifficulty
): AIDecisionContext {
    const standing = computeNetWorthStanding(company, state);
    return {
        company,
        macro: state.macro,
        gameYear: state.currentDate.getFullYear(),
        difficulty,
        stance: normalizeAiStance(company.aiStance),
        currentDate: state.currentDate,
        ...standing
    };
}
