/**
 * Weekly simulation orchestrator: global passes, per-company pipeline, proposals, market share.
 */

import type { GameState, Company } from '#lib/game/types.js';
import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';
import { cleanupExpiredProposals, pruneOldProposals } from '#lib/game/proposals/proposals.js';
import { applyAiWeeklyBudgets } from './weeklyAiBudgetPass';
import { computeAndSetHumanLaborScarcity } from './WorkforceProcessor';
import { applyWeeklyAiWorkforcePasses } from './weeklyAiWorkforce';
import { applyWeeklyRdSafetyPatents } from './weeklyRdAndPatents';
import { applyWeeklyMarketingBrandEngineeringManufacturing } from './weeklyMarketingBrandQuality';
import { applyWeeklySettlement } from './weeklySettlement';

export { getWeeklyBrandDecay, getWeeklyQualityDecay } from '#lib/game/weekly/brandQualityDecay.js';

/** Global AI budgets, scarcity, active companies, market share reshuffle, proposal hygiene. */
export function processWeeklyUpdates(state: GameState): void {
    applyAiWeeklyBudgets(state);
    computeAndSetHumanLaborScarcity(state);

    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;
        processOneCompanyWeekly(company, state);
    }

    CorporateCalculator.redistributeMarketShareByIndustry(state.companies, state.macro);

    cleanupExpiredProposals(state);
    pruneOldProposals(state);
}

export function processOneCompanyWeekly(company: Company, state: GameState): void {
    applyWeeklyAiWorkforcePasses(company, state);
    applyWeeklyRdSafetyPatents(company, state);
    applyWeeklyMarketingBrandEngineeringManufacturing(company, state);
    applyWeeklySettlement(company, state);
}
