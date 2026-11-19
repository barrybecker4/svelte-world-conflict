import { describe, it, expect } from 'vitest';
import type { Company } from '#lib/game/types.js';
import {
    sortCompaniesForComparison,
    comparisonRowsMarketShare,
    comparisonRowsDailyCostTotal
} from '../companyComparisonRows';

function companyStub(id: string, founderId: string, opts: { marketShare?: number; dailyTotal?: number } = {}): Company {
    const marketShare = opts.marketShare ?? 0;
    const total = opts.dailyTotal ?? 0;
    return {
        id,
        founderId,
        name: `Company ${id}`,
        marketShare,
        dailyCosts: { total }
    } as Company;
}

describe('sortCompaniesForComparison', () => {
    it('moves viewer company to the front', () => {
        const companies = [
            companyStub('c1', 'alice', { marketShare: 1 }),
            companyStub('c2', 'bob', { marketShare: 2 }),
            companyStub('c3', 'carol', { marketShare: 3 })
        ];
        const sorted = sortCompaniesForComparison(companies, 'bob');
        expect(sorted.map(c => c.founderId)).toEqual(['bob', 'alice', 'carol']);
    });

    it('leaves order unchanged when viewer id is not found', () => {
        const companies = [
            companyStub('c1', 'alice', { marketShare: 1 }),
            companyStub('c2', 'bob', { marketShare: 2 })
        ];
        const sorted = sortCompaniesForComparison(companies, 'nobody');
        expect(sorted.map(c => c.founderId)).toEqual(['alice', 'bob']);
    });

    it('leaves order unchanged when viewer id is null', () => {
        const companies = [companyStub('c1', 'alice', { marketShare: 1 })];
        const sorted = sortCompaniesForComparison(companies, null);
        expect(sorted.map(c => c.founderId)).toEqual(['alice']);
    });

    it('does not reorder when viewer is already first', () => {
        const companies = [companyStub('c1', 'me', { marketShare: 1 }), companyStub('c2', 'other', { marketShare: 2 })];
        const sorted = sortCompaniesForComparison(companies, 'me');
        expect(sorted.map(c => c.founderId)).toEqual(['me', 'other']);
    });
});

describe('comparisonRowsMarketShare', () => {
    it('sets isViewer only for the matching founder', () => {
        const sorted = sortCompaniesForComparison(
            [companyStub('c1', 'alice', { marketShare: 1.5 }), companyStub('c2', 'bob', { marketShare: 2.25 })],
            'bob'
        );
        const rows = comparisonRowsMarketShare(sorted, 'bob');
        expect(rows).toHaveLength(2);
        expect(rows[0].companyName).toBe('Company c2');
        expect(rows[0].isViewer).toBe(true);
        expect(rows[0].value).toBe('2.250%');
        expect(rows[1].isViewer).toBe(false);
        expect(rows[1].value).toBe('1.500%');
    });
});

describe('comparisonRowsDailyCostTotal', () => {
    it('formats daily cost and marks viewer row', () => {
        const sorted = sortCompaniesForComparison(
            [companyStub('c1', 'alice', { dailyTotal: 1_000 }), companyStub('c2', 'bob', { dailyTotal: 2_000 })],
            'bob'
        );
        const rows = comparisonRowsDailyCostTotal(sorted, 'bob', n => `$${n}`);
        expect(rows[0].value).toBe('$2000');
        expect(rows[0].isViewer).toBe(true);
        expect(rows[1].value).toBe('$1000');
        expect(rows[1].isViewer).toBe(false);
    });
});
