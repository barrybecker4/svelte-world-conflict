import type { Company, GameState } from '#lib/game/types.js';
import { getDeflationAdjustedBaselineSharePriceForWarning } from '#lib/game/company/purchasingPower.js';
import { updateCompany } from '#lib/game/simulation/companyUpdater.js';
import {
    appendSummarySharePriceWarning,
    isSharePriceWarningOnCooldown,
    isWithinPostBitcoinStandardSharePriceWarningGrace,
    wouldCompanyEmitSharePriceWarning
} from '#lib/game/simulation/sharePriceWarnings.js';

export interface SharePriceBroadcastState {
    previousSharePriceByCompany: Map<string, number>;
    lastSharePriceWarningDayByCompany: Map<string, number>;
}

export function updateCompaniesDaily(state: GameState, broadcastState: SharePriceBroadcastState): void {
    const macro = state.macro;
    if (isWithinPostBitcoinStandardSharePriceWarningGrace(macro, state.currentDate)) return;
    const nowMs = state.currentDate.getTime();
    const isBitcoinStandard = macro.monetaryStandard === 'bitcoin';
    const pendingWarnings = collectPendingWarnings(state, broadcastState, isBitcoinStandard, nowMs);
    if (pendingWarnings.length === 0) return;
    if (isSharePriceWarningOnCooldown(state.eventLog ?? [], nowMs)) return;
    appendSummarySharePriceWarning(
        state,
        pendingWarnings.map(pendingWarning => pendingWarning.company)
    );
    for (const pendingWarning of pendingWarnings) {
        broadcastState.lastSharePriceWarningDayByCompany.set(pendingWarning.company.id, nowMs);
    }
}

function collectPendingWarnings(
    state: GameState,
    broadcastState: SharePriceBroadcastState,
    isBitcoinStandard: boolean,
    nowMs: number
): Array<{ company: Company }> {
    const pendingWarnings: Array<{ company: Company }> = [];
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;
        const baselineSharePrice = getDeflationAdjustedBaselineSharePriceForWarning(
            company,
            state.macro,
            state.currentDate
        );
        const sharePriceStartOfDay = company.sharePrice;
        const previousPrice = broadcastState.previousSharePriceByCompany.get(company.id) ?? company.sharePrice;
        updateCompany(company, state, { previousSharePrice: previousPrice });
        const sharePrice = company.sharePrice;
        broadcastState.previousSharePriceByCompany.set(company.id, sharePrice);
        if (
            wouldCompanyEmitSharePriceWarning(
                company,
                state.tickCount,
                sharePriceStartOfDay,
                previousPrice,
                sharePrice,
                baselineSharePrice,
                isBitcoinStandard,
                nowMs,
                broadcastState.lastSharePriceWarningDayByCompany
            )
        ) {
            pendingWarnings.push({ company });
        }
    }
    return pendingWarnings;
}
