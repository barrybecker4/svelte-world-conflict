import { describe, expect, it } from 'vitest';
import type { Company, GameState } from '$lib/game/types';
import { aggregateCompanyBtcHoldings } from '../updateCadence';

function minimalGameState(companies: Map<string, Company>): GameState {
    return { companies } as GameState;
}

describe('aggregateCompanyBtcHoldings', () => {
    it('returns 0 for empty companies', () => {
        expect(aggregateCompanyBtcHoldings(minimalGameState(new Map()))).toBe(0);
    });

    it('sums portfolio.bitcoin, treating missing portfolio as 0', () => {
        const companies = new Map<string, Company>([
            ['a', { portfolio: { bitcoin: 1.5 } } as Company],
            ['b', {} as Company],
            ['c', { portfolio: { bitcoin: 2 } } as Company]
        ]);
        expect(aggregateCompanyBtcHoldings(minimalGameState(companies))).toBeCloseTo(3.5);
    });

    it('excludes preset treasury BTC reserved from in-game supply accounting', () => {
        const companies = new Map<string, Company>([
            [
                'a',
                {
                    portfolio: { bitcoin: 800_000 },
                    portfolioBtcExcludedFromInGameSupply: 800_000
                } as Company
            ],
            ['b', { portfolio: { bitcoin: 10 } } as Company]
        ]);
        expect(aggregateCompanyBtcHoldings(minimalGameState(companies))).toBe(10);
    });

    it('treats missing bitcoin field as 0', () => {
        const companies = new Map<string, Company>([['a', { portfolio: {} } as Company]]);
        expect(aggregateCompanyBtcHoldings(minimalGameState(companies))).toBe(0);
    });
});
