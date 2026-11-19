import type { Company, GameEvent, ActiveEvent } from '#lib/game/types.js';
import type { PeriodicChecksResult } from './periodic/runPeriodicGameChecks';

export interface ApplyPeriodicChecksResultSetters {
    setLastEventCount: (v: number) => void;
    setLastPolicyDebugLog: (v: number) => void;
    setPreviousCompanyStatus: (v: 'active' | 'bankrupt' | 'acquired' | null) => void;
    appendBlackSwanPending: (events: ActiveEvent[]) => void;
    setStockPriceWarningEvent: (e: GameEvent | null) => void;
    setBankruptCompany: (c: Company | null) => void;
    setPendingBankruptCompany: (c: Company | null) => void;
    setOtherPlayerBankruptEvent: (e: GameEvent | null) => void;
}

export function applyPeriodicChecksResult(
    result: PeriodicChecksResult,
    setters: ApplyPeriodicChecksResultSetters
): void {
    setters.setLastEventCount(result.lastEventCount);
    setters.setLastPolicyDebugLog(result.lastPolicyDebugLog);
    setters.setPreviousCompanyStatus(result.previousCompanyStatus);
    if (result.blackSwanEvents?.length) {
        setters.appendBlackSwanPending(result.blackSwanEvents);
    }
    if (result.stockPriceWarningEvent) {
        setters.setStockPriceWarningEvent(result.stockPriceWarningEvent);
    }
    if (result.bankruptCompany) {
        if (result.stockPriceWarningEvent) {
            setters.setPendingBankruptCompany(result.bankruptCompany);
        } else {
            setters.setBankruptCompany(result.bankruptCompany);
        }
    }
    if (result.otherPlayerBankruptEvent) {
        setters.setOtherPlayerBankruptEvent(result.otherPlayerBankruptEvent);
    }
}
