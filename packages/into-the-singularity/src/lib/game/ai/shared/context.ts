import type { AiCompanyPreset, AiDifficulty, AiStance, Company, GameState } from '$lib/game/types';
import { normalizeAiCompanyPreset, normalizeAiStance } from '$lib/game/constants';
import {
    AI_COMPANY_PRESET_PROFILES,
    type AiCompanyBehaviorProfile,
    type InvestmentProfile
} from './companyPresetProfiles';
import {
    TREASURY_FULL_BTC_INVEST_RULES_MIN_ADOPTION_PCT,
    TREASURY_FULL_BTC_INVEST_RULES_MIN_YEARS
} from '$lib/game/constants/bitcoinTreasuryConstants';

export interface AIDecisionContext {
    company: Company;
    macro: GameState['macro'];
    gameYear: number;
    difficulty: AiDifficulty;
    stance: AiStance;
    aiCompanyPreset?: AiCompanyPreset;
    profile?: AiCompanyBehaviorProfile;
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
export function investmentProfileForStance(
    stance: AiStance,
    profile?: AiCompanyBehaviorProfile
): InvestmentProfile {
    if (profile?.investmentProfileOverride) return profile.investmentProfileOverride;
    if (stance === 'rd_racer') return 'easy';
    if (stance === 'diversified') return 'medium';
    return 'hard';
}

/** Corporate BTC treasury preset (Strategy today; extensible to other presets). */
export function isBitcoinTreasuryCompany(context: AIDecisionContext): boolean {
    return context.profile?.bitcoinTreasuryCompany === true;
}

/**
 * Full force-hard-BTC investment path (starter, reserve, strict caps). For treasury companies,
 * deferred until adoption/years thresholds so one AI does not instantly corner spot BTC.
 */
export function treasuryFullBitcoinInvestRulesActive(context: AIDecisionContext): boolean {
    if (!isBitcoinTreasuryCompany(context)) return true;
    const years = context.macro.yearsElapsed ?? 0;
    const adoption = context.macro.bitcoinAdoption ?? 0;
    return (
        years >= TREASURY_FULL_BTC_INVEST_RULES_MIN_YEARS &&
        adoption >= TREASURY_FULL_BTC_INVEST_RULES_MIN_ADOPTION_PCT
    );
}

/** Strong BTC caps, reservation, and starter paths (stance or hard difficulty). */
export function usesHardBitcoinInvestmentRules(context: AIDecisionContext): boolean {
    if (context.profile?.forceHardBitcoinRules) {
        /** Treasury: defer `forceHardBitcoinRules` until adoption/years catch up (maximalist stance alone would always be true). */
        if (isBitcoinTreasuryCompany(context) && !treasuryFullBitcoinInvestRulesActive(context)) {
            return false;
        }
        return true;
    }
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
    const aiCompanyPreset = normalizeAiCompanyPreset(company.aiCompanyPreset);
    const profile = aiCompanyPreset ? AI_COMPANY_PRESET_PROFILES[aiCompanyPreset] : undefined;
    const stance = profile?.impliedStance ?? normalizeAiStance(company.aiStance);
    return {
        company,
        macro: state.macro,
        gameYear: state.currentDate.getFullYear(),
        difficulty,
        stance,
        aiCompanyPreset,
        profile,
        currentDate: state.currentDate,
        ...standing
    };
}
