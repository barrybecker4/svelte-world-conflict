import type { Company, GameState } from '#lib/game/types.js';
import { v4 as uuidv4 } from 'uuid';
import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';
import { applyRDInvestment } from '#lib/game/techTree/techTree.js';
import { applyRDToPatents } from '#lib/game/patents/patents.js';
import { appendEvent } from '#lib/game/utils/eventLogUtils.js';
import { RD_BASE_COST_PER_PATENT, PATENT_COST_GROWTH_PER_UNLOCK } from '#lib/game/constants/gameConstants.js';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import {
    INDUSTRY_BUDGET_PREFERENCES,
    getSpendingEffectivenessMultiplier,
    getMinAdvisable
} from '#lib/game/constants/industryBudgetPreferences.js';
import { getPurchasingPowerMultiplier } from '#lib/game/company/purchasingPower.js';
import { applySafetyScoreWeeklyUpdate } from '#lib/game/company/safetyResearch.js';
import { calculateWeeklySpending } from './weeklySpendHelpers';

export function applyWeeklyRdSafetyPatents(company: Company, state: GameState): void {
    const weeklyRD = calculateWeeklySpending(company, 'rd', state.macro);
    const rdSafetyShareRaw = company.weeklyBudget.rdSafetyShare ?? 0;
    const rdSafetyShare = Math.max(0, Math.min(100, rdSafetyShareRaw)) / 100;
    const weeklyRDSafety = weeklyRD * rdSafetyShare;
    const weeklyRDCapability = weeklyRD - weeklyRDSafety;

    applySafetyScoreWeeklyUpdate(company, weeklyRDSafety);

    if (weeklyRDCapability <= 0) return;

    const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
    const rdMin = getMinAdvisable(prefs.rdGuidance, prefs.rdMin ?? 10);
    const rdEffectiveness = getSpendingEffectivenessMultiplier(company.weeklyBudget.rdPercent, rdMin);
    CorporateCalculator.updateProductQuality(company, weeklyRDCapability * rdEffectiveness, state.macro);
    if (company.techState.rdFocus) {
        applyRDInvestment(company, weeklyRDCapability, company.techState.rdFocus, state.macro);
    }
    const unlockedCount = company.techState.unlockedPatents?.length ?? 0;
    const costPerPatent =
        RD_BASE_COST_PER_PATENT *
        getPurchasingPowerMultiplier(state.macro) *
        (1 + PATENT_COST_GROWTH_PER_UNLOCK * unlockedCount);
    const gameStart = new Date(state.config.startDate);
    const atDate = new Date(state.currentDate);
    const patentRng = new RandomNumberGenerator(`patent-rd-${company.id}-${atDate.toISOString().slice(0, 10)}`);
    const discoveredPatent = applyRDToPatents(company, weeklyRDCapability, costPerPatent, {
        currentDate: atDate,
        gameStartDate: gameStart,
        patentWeeklyRandom01: patentRng.next()
    });
    if (!discoveredPatent) return;
    appendEvent(state, {
        id: uuidv4(),
        type: 'patent_discovered',
        timestamp: new Date(state.currentDate),
        title: discoveredPatent.name,
        description: discoveredPatent.description,
        companyId: company.id,
        companyName: company.name,
        data: { patentId: discoveredPatent.id }
    });
}
