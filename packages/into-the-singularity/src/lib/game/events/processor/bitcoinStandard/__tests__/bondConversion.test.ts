import { describe, expect, it } from 'vitest';
import type { Company } from '$lib/game/types';
import {
    convertBondsWithRevaluedBitcoin,
    getBondConversionEntries
} from '../bondConversion';

function makeCompany(id: string, bondIndex: number): Company {
    return {
        id,
        status: 'active',
        cash: 0,
        portfolio: {
            stock_index: 0,
            bond_index: bondIndex,
            gold: 0,
            bitcoin: 0,
            real_estate: 0,
            player_companies: new Map()
        }
    } as Company;
}

describe('bitcoin bond conversion helpers', () => {
    it('collects only active companies with positive bond positions', () => {
        const activeWithBonds = makeCompany('a', 12);
        const activeWithoutBonds = makeCompany('b', 0);
        const inactive = { ...makeCompany('c', 20), status: 'acquired' } as Company;
        const companies = new Map<string, Company>([
            ['a', activeWithBonds],
            ['b', activeWithoutBonds],
            ['c', inactive]
        ]);

        const entries = getBondConversionEntries(companies, 100);
        expect(entries).toHaveLength(1);
        expect(entries[0].bondDollars).toBe(1200);
    });

    it('allocates available bitcoin proportionally and clears bond holdings', () => {
        const first = makeCompany('a', 10);
        const second = makeCompany('b', 30);
        const entries = [
            { company: first, bondDollars: 1000 },
            { company: second, bondDollars: 3000 }
        ];

        convertBondsWithRevaluedBitcoin(entries, 2, 4000);

        expect(first.portfolio.bond_index).toBe(0);
        expect(second.portfolio.bond_index).toBe(0);
        expect(first.portfolio.bitcoin).toBeCloseTo(0.5, 8);
        expect(second.portfolio.bitcoin).toBeCloseTo(1.5, 8);
    });
});
