import { describe, it, expect } from 'vitest';
import { getMyCompanyFromState, getTimeVoteFromState } from '../getMyCompanyFromState';
import type { Company } from '#lib/game/types.js';

function makeCompany(id: string, founderId: string): Company {
    return {
        id,
        founderId,
        name: `Company ${id}`,
        status: 'active',
        sharePrice: 1,
        netWorth: 0,
        cash: 0
    } as Company;
}

describe('getMyCompanyFromState', () => {
    it('returns company when playerId matches founderId in Map', () => {
        const company = makeCompany('c1', 'player1');
        const state = { companies: new Map([['c1', company]]) };
        const result = getMyCompanyFromState(state, 'player1');
        expect(result).toBe(company);
    });

    it('returns company when companies is Record', () => {
        const company = makeCompany('c1', 'player1');
        const state = { companies: { c1: company } };
        const result = getMyCompanyFromState(state, 'player1');
        expect(result).toBe(company);
    });

    it('returns null when playerId is null', () => {
        const state = { companies: new Map([['c1', makeCompany('c1', 'p1')]]) };
        expect(getMyCompanyFromState(state, null)).toBeNull();
    });

    it('returns null when no company has matching founderId', () => {
        const state = { companies: new Map([['c1', makeCompany('c1', 'other')]]) };
        expect(getMyCompanyFromState(state, 'player1')).toBeNull();
    });
});

describe('getTimeVoteFromState', () => {
    it('returns vote from Map when present', () => {
        const state = { timeControl: { playerVotes: new Map([['player1', 2]]) } };
        expect(getTimeVoteFromState(state, 'player1')).toBe(2);
    });

    it('returns vote from Record when present', () => {
        const state = { timeControl: { playerVotes: { player1: 3 } } };
        expect(getTimeVoteFromState(state, 'player1')).toBe(3);
    });

    it('returns undefined when playerId not in votes', () => {
        const state = { timeControl: { playerVotes: new Map([['other', 1]]) } };
        expect(getTimeVoteFromState(state, 'player1')).toBeUndefined();
    });

    it('returns undefined when timeControl or playerVotes missing', () => {
        expect(getTimeVoteFromState({} as Parameters<typeof getTimeVoteFromState>[0], 'player1')).toBeUndefined();
        expect(
            getTimeVoteFromState({ timeControl: {} } as Parameters<typeof getTimeVoteFromState>[0], 'player1')
        ).toBeUndefined();
    });
});
