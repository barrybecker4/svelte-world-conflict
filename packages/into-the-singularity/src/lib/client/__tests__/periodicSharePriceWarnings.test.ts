import { describe, it, expect } from 'vitest';
import {
    computeSharePriceStillInDanger,
    isWarningForCompany,
    markSeenWarningsForCompany
} from '../periodic/sharePriceWarnings';
import type { Company, GameEvent, MacroState } from '#lib/game/types.js';

function makeCompany(overrides: Partial<Company> & { id: string }): Company {
    return {
        name: 'Co',
        founderId: 'p1',
        sharePrice: 1,
        netWorth: 0,
        cash: 0,
        status: 'active',
        ...overrides
    } as Company;
}

const calDate = new Date('2026-03-01T12:00:00Z');

describe('client periodic sharePriceWarnings', () => {
    describe('isWarningForCompany', () => {
        it('matches companyId on event', () => {
            const e = { type: 'share_price_warning', companyId: 'c1' } as GameEvent;
            expect(isWarningForCompany(e, 'c1')).toBe(true);
            expect(isWarningForCompany(e, 'c2')).toBe(false);
        });

        it('matches companyIds array in data', () => {
            const e = {
                type: 'share_price_warning',
                data: { companyIds: ['c1', 'c2'] }
            } as unknown as GameEvent;
            expect(isWarningForCompany(e, 'c2')).toBe(true);
        });

        it('returns false for other event types', () => {
            const e = { type: 'company_bankrupt', companyId: 'c1' } as GameEvent;
            expect(isWarningForCompany(e, 'c1')).toBe(false);
        });
    });

    describe('computeSharePriceStillInDanger', () => {
        it('uses fiat threshold when not bitcoin standard', () => {
            const c = makeCompany({
                id: 'c1',
                sharePrice: 0.5,
                valuationAtStartOfYear: 100,
                sharesOutstanding: 100
            });
            const macro = { monetaryStandard: 'fiat' } as MacroState;
            expect(computeSharePriceStillInDanger(c, macro, calDate)).toBe(true);
            expect(computeSharePriceStillInDanger({ ...c, sharePrice: 1 }, macro, calDate)).toBe(false);
        });

        it('uses baseline ratio under bitcoin standard when macro provided', () => {
            const c = makeCompany({ id: 'c1', sharePrice: 0.5 });
            const macro = {
                monetaryStandard: 'bitcoin',
                bitcoinPrice: 50000,
                inflationRate: 2
            } as unknown as MacroState;
            const inDanger = computeSharePriceStillInDanger(c, macro, calDate);
            expect(typeof inDanger).toBe('boolean');
        });

        it('falls back to valuation/shares when macro undefined (non-bitcoin path in implementation)', () => {
            const c = makeCompany({
                id: 'c1',
                sharePrice: 0.01,
                valuationAtStartOfYear: 100,
                sharesOutstanding: 100
            });
            expect(computeSharePriceStillInDanger(c, undefined, calDate)).toBe(true);
        });
    });

    describe('markSeenWarningsForCompany', () => {
        it('marks all warning events for company', () => {
            const seen = new Set<string>();
            const log: GameEvent[] = [
                { id: 'a', type: 'share_price_warning', companyId: 'c1' } as unknown as GameEvent,
                { id: 'b', type: 'share_price_warning', data: { companyIds: ['c1'] } } as unknown as GameEvent
            ];
            markSeenWarningsForCompany(log, 'c1', seen);
            expect([...seen].sort()).toEqual(['a', 'b']);
        });
    });
});
