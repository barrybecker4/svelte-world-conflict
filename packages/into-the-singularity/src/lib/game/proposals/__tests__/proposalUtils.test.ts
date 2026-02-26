import { describe, it, expect } from 'vitest';
import {
    findCompanyIdByFounderId,
    resolveCompaniesMap,
    resolvePlayersList
} from '../proposalUtils';
import type { Company, GameRecord } from '$lib/game/types';

function makeCompany(id: string, founderId: string, name: string): Company {
    return {
        id,
        founderId,
        name,
        status: 'active',
        cash: 0,
        valuation: 0,
        sharePrice: 0,
        totalDebt: 0,
        netWorth: 0,
        timeVote: 1,
        portfolio: { holdings: [], cashReserve: 0 },
        weeklyBudget: {} as any,
        techState: { unlockedMilestones: [], unlockedPatents: [] },
        employees: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 }
    } as unknown as Company;
}

describe('findCompanyIdByFounderId', () => {
    it('returns company id for matching founder', () => {
        const companies = new Map<string, Company>([
            ['c1', makeCompany('c1', 'p1', 'Co1')],
            ['c2', makeCompany('c2', 'p2', 'Co2')]
        ]);
        expect(findCompanyIdByFounderId(companies, 'p1')).toBe('c1');
        expect(findCompanyIdByFounderId(companies, 'p2')).toBe('c2');
    });

    it('returns undefined when founder not found', () => {
        const companies = new Map<string, Company>([
            ['c1', makeCompany('c1', 'p1', 'Co1')]
        ]);
        expect(findCompanyIdByFounderId(companies, 'p99')).toBeUndefined();
    });
});

describe('resolveCompaniesMap', () => {
    it('returns existing Map when already Map', () => {
        const companies = new Map<string, Company>([['c1', makeCompany('c1', 'p1', 'Co1')]]);
        const gs = { companies } as any;
        const result = resolveCompaniesMap(gs);
        expect(result).toBe(companies);
    });

    it('converts Record to Map and mutates gameState', () => {
        const gs = { companies: { c1: makeCompany('c1', 'p1', 'Co1') } } as any;
        const result = resolveCompaniesMap(gs);
        expect(result instanceof Map).toBe(true);
        expect(result.get('c1')?.name).toBe('Co1');
        expect(gs.companies instanceof Map).toBe(true);
    });
});

describe('resolvePlayersList', () => {
    it('returns game.players when present', () => {
        const companies = new Map<string, Company>([['c1', makeCompany('c1', 'p1', 'Co1')]]);
        const game = { players: [{ playerId: 'p1', name: 'P1', isAI: false, joinedAt: 0 }] } as GameRecord;
        const result = resolvePlayersList(game, companies);
        expect(result).toHaveLength(1);
        expect(result[0].playerId).toBe('p1');
    });

    it('derives from companies when game.players empty', () => {
        const companies = new Map<string, Company>([
            ['c1', makeCompany('c1', 'p1', 'Co1')],
            ['c2', makeCompany('c2', 'p2', 'Co2')]
        ]);
        const game = { players: [] } as unknown as GameRecord;
        const result = resolvePlayersList(game, companies);
        expect(result).toHaveLength(2);
        expect(result[0]).toMatchObject({ playerId: 'p1', companyId: 'c1', name: 'Co1' });
        expect(result[1]).toMatchObject({ playerId: 'p2', companyId: 'c2', name: 'Co2' });
    });
});
