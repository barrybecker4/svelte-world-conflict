import { logger } from 'multiplayer-framework/shared';
import type { Company, ActiveEvent, GameEvent } from '#lib/game/types.js';
import { isWorldEventDialogId } from '../constants/worldEventDialogIds';
import { isWarningForCompany } from './sharePriceWarnings';
import type { BlackSwanResult, PeriodicChecksResult, PeriodicChecksState } from './periodicChecksTypes';

export function buildInitialResult(state: PeriodicChecksState): PeriodicChecksResult {
    return {
        blackSwanEvents: [],
        bankruptCompany: null,
        otherPlayerBankruptEvent: null,
        stockPriceWarningEvent: null,
        lastEventCount: state.lastEventCount,
        previousCompanyStatus: state.previousCompanyStatus,
        lastPolicyDebugLog: state.lastPolicyDebugLog
    };
}

export function computeBlackSwanEvents(
    lastEventCount: number,
    activeEvents: ActiveEvent[],
    seenBlackSwanDialogEventIds: Set<string>
): BlackSwanResult {
    const nextEventCount = Math.max(lastEventCount, activeEvents.length);
    if (lastEventCount < 0) {
        return { blackSwanEvents: [], lastEventCount: nextEventCount };
    }

    const blackSwanEvents = activeEvents.filter(event => {
        if (isWorldEventDialogId(event.id)) return false;
        if (seenBlackSwanDialogEventIds.has(event.id)) return false;
        return true;
    });

    return { blackSwanEvents, lastEventCount: nextEventCount };
}

export function computeBankruptCompany(
    previousStatus: 'active' | 'bankrupt' | 'acquired' | null,
    currentStatus: 'active' | 'bankrupt' | 'acquired',
    company: Company
): Company | null {
    if (previousStatus !== 'active') return null;
    if (currentStatus !== 'bankrupt') return null;
    return company;
}

export function findUnseenSharePriceWarning(
    eventLog: GameEvent[],
    companyId: string,
    seenIds: Set<string>
): GameEvent | null {
    const unseen = eventLog.find(event => {
        if (seenIds.has(event.id)) return false;
        return isWarningForCompany(event, companyId);
    });
    return unseen ?? null;
}

export function isUnseenOtherBankruptLogEntry(
    logEvent: GameEvent,
    selfCompanyId: string,
    seenIds: Set<string>
): boolean {
    if (logEvent.type !== 'company_bankrupt') return false;
    if (logEvent.companyId == null) return false;
    if (logEvent.companyId === selfCompanyId) return false;
    if (seenIds.has(logEvent.id)) return false;
    return true;
}

export function isBankruptCompanyInMap(companiesMap: Map<string, Company>, companyId: string): boolean {
    const c = companiesMap.get(companyId);
    return c != null && c.status === 'bankrupt';
}

export function findUnseenOtherBankruptcyEvent(
    eventLog: GameEvent[],
    companyId: string,
    seenIds: Set<string>,
    companiesMap: Map<string, Company> | undefined
): GameEvent | null {
    if (!companiesMap) return null;

    const event = eventLog.find(logEvent => isUnseenOtherBankruptLogEntry(logEvent, companyId, seenIds));
    if (!event?.companyId) return null;

    if (!isBankruptCompanyInMap(companiesMap, event.companyId)) return null;
    return event;
}

export function updatePolicyDebugLog(
    shouldLogPolicy: boolean,
    now: number,
    result: { lastPolicyDebugLog: number },
    logMessage: string
): void {
    result.lastPolicyDebugLog = now;
    if (!shouldLogPolicy || logMessage.length === 0) return;
    logger.debug(logMessage);
}
