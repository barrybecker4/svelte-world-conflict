import type { Company, GameEvent, MacroState } from '#lib/game/types.js';
import { getGameCurrentDate } from './gameCurrentDate';
import { findUnseenOtherBankruptcyEvent, findUnseenSharePriceWarning } from './periodicChecksPure';
import type { PeriodicChecksResultMutable, PeriodicChecksStateRef } from './periodicChecksTypes';
import { computeSharePriceStillInDanger, markSeenWarningsForCompany } from './sharePriceWarnings';

export type {
    BlackSwanResult,
    PeriodicChecksResult,
    PeriodicChecksResultMutable,
    PeriodicChecksState,
    PeriodicChecksStateRef
} from './periodicChecksTypes';

export {
    buildInitialResult,
    computeBankruptCompany,
    computeBlackSwanEvents,
    findUnseenOtherBankruptcyEvent,
    findUnseenSharePriceWarning,
    isBankruptCompanyInMap,
    isUnseenOtherBankruptLogEntry,
    updatePolicyDebugLog
} from './periodicChecksPure';

export { applyBlackSwanAndBankruptcy } from './applyPeriodicBlackSwan';

function applySharePriceWarningChecks(
    gameStateData: {
        eventLog?: GameEvent[];
        macro?: MacroState;
        currentDate: Date;
    },
    company: Company,
    state: PeriodicChecksStateRef,
    result: PeriodicChecksResultMutable
): void {
    const eventLog = gameStateData.eventLog ?? [];
    const sharePriceWarning = findUnseenSharePriceWarning(eventLog, company.id, state.seenSharePriceWarningIds);
    if (!sharePriceWarning) return;

    const currentDate = getGameCurrentDate(gameStateData);
    const stillInDanger = computeSharePriceStillInDanger(company, gameStateData.macro, currentDate);
    if (!stillInDanger) {
        state.seenSharePriceWarningIds.add(sharePriceWarning.id);
        return;
    }

    markSeenWarningsForCompany(eventLog, company.id, state.seenSharePriceWarningIds);
    result.stockPriceWarningEvent = sharePriceWarning;
}

function applyOtherBankruptcyChecks(
    gameStateData: {
        eventLog?: GameEvent[];
        companies?: Map<string, Company>;
    },
    company: Company,
    state: PeriodicChecksStateRef,
    result: PeriodicChecksResultMutable
): void {
    const eventLog = gameStateData.eventLog ?? [];
    const otherBankruptcy = findUnseenOtherBankruptcyEvent(
        eventLog,
        company.id,
        state.seenBankruptcyEventIds,
        gameStateData.companies
    );
    if (!otherBankruptcy) return;
    state.seenBankruptcyEventIds.add(otherBankruptcy.id);
    result.otherPlayerBankruptEvent = otherBankruptcy;
}

export function applyEventLogChecks(
    gameStateData: {
        eventLog?: GameEvent[];
        companies?: Map<string, Company>;
        macro?: MacroState;
        currentDate: Date;
    },
    company: Company,
    state: PeriodicChecksStateRef,
    result: PeriodicChecksResultMutable
): void {
    applySharePriceWarningChecks(gameStateData, company, state, result);
    applyOtherBankruptcyChecks(gameStateData, company, state, result);
}
