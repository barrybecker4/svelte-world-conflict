import { describe, it, expect } from 'vitest';
import { resolveCreateProposalContext } from '../proposalContext';
import type { Company, GameRecord, GameState } from '#lib/game/types.js';

function company(id: string, founderId: string, name: string): Company {
    return {
        id,
        founderId,
        name,
        status: 'active',
        cash: 1,
        valuation: 1,
        sharePrice: 1,
        sharesOutstanding: 1,
        totalDebt: 0,
        netWorth: 1,
        timeVote: 1,
        portfolio: {} as Company['portfolio'],
        weeklyBudget: {} as Company['weeklyBudget'],
        techState: {} as Company['techState'],
        humanEmployees: 0,
        aiEmployees: { assistants: 0, workers: 0, managers: 0, executives: 0 },
        humanWorkforce: { count: 0, averageSalary: 0 }
    } as Company;
}

function gameWithTwoCompanies(): GameRecord {
    const companies = new Map<string, Company>([
        ['c1', company('c1', 'p1', 'Alpha')],
        ['c2', company('c2', 'p2', 'Beta')]
    ]);
    const gameState = {
        companies,
        proposals: new Map(),
        macro: {}
    } as unknown as GameState;
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [
            { playerId: 'p1', name: 'P1', isAI: false, joinedAt: 0, slotIndex: 0, companyId: 'c1' },
            { playerId: 'p2', name: 'P2', isAI: false, joinedAt: 0, slotIndex: 1, companyId: 'c2' }
        ],
        gameState,
        createdAt: 0,
        lastUpdateAt: 0
    };
}

describe('resolveCreateProposalContext', () => {
    it('resolves from and to companies by player id', () => {
        const game = gameWithTwoCompanies();
        const ctx = resolveCreateProposalContext(game, 'p1', 'p2', undefined);
        expect(ctx).not.toBeNull();
        expect(ctx!.fromCompanyId).toBe('c1');
        expect(ctx!.toCompanyId).toBe('c2');
    });

    it('accepts toPlayerId as target company id', () => {
        const game = gameWithTwoCompanies();
        const ctx = resolveCreateProposalContext(game, 'p1', 'c2', undefined);
        expect(ctx?.toCompanyId).toBe('c2');
        expect(ctx?.toPlayer.playerId).toBe('p2');
    });
});
