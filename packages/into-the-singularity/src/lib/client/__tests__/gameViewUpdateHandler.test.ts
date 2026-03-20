import { describe, expect, it, vi } from 'vitest';
import { applyPeriodicChecksResult } from '../gameViewUpdateHandler';

describe('applyPeriodicChecksResult', () => {
    it('sends bankruptcy to pending when stock warning exists', () => {
        const setters = {
            setLastEventCount: vi.fn(),
            setLastPolicyDebugLog: vi.fn(),
            setPreviousCompanyStatus: vi.fn(),
            appendBlackSwanPending: vi.fn(),
            setStockPriceWarningEvent: vi.fn(),
            setBankruptCompany: vi.fn(),
            setPendingBankruptCompany: vi.fn(),
            setOtherPlayerBankruptEvent: vi.fn(),
            setShowPolicyModal: vi.fn()
        };

        applyPeriodicChecksResult(
            {
                blackSwanEvents: [],
                bankruptCompany: { id: 'c1' } as never,
                otherPlayerBankruptEvent: null,
                stockPriceWarningEvent: { id: 'e1' } as never,
                showPolicyModal: false,
                lastEventCount: 1,
                previousCompanyStatus: 'active',
                lastPolicyDebugLog: 10
            },
            setters
        );

        expect(setters.setPendingBankruptCompany).toHaveBeenCalledTimes(1);
        expect(setters.setBankruptCompany).not.toHaveBeenCalled();
    });
});
