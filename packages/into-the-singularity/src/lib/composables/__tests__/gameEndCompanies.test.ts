import { describe, expect, it } from 'vitest';
import { getGameEndCompanies } from '../game-end/gameEndCompanies';
import type { Company, GameState } from '#lib/game/types.js';

function company(id: string, status: Company['status']): Company {
    return { id, status, name: id } as Company;
}

describe('getGameEndCompanies', () => {
    it('filters acquired companies from Map collections', () => {
        const state = {
            companies: new Map<string, Company>([
                ['active', company('active', 'active')],
                ['acquired', company('acquired', 'acquired')],
                ['bankrupt', company('bankrupt', 'bankrupt')]
            ])
        } as GameState;

        const rows = getGameEndCompanies(state);
        expect(rows.map(c => c.id)).toEqual(['active', 'bankrupt']);
    });

    it('filters acquired companies from object collections', () => {
        const state = {
            companies: {
                active: company('active', 'active'),
                acquired: company('acquired', 'acquired'),
                bankrupt: company('bankrupt', 'bankrupt')
            }
        } as unknown as GameState;

        const rows = getGameEndCompanies(state);
        expect(rows.map(c => c.id)).toEqual(['active', 'bankrupt']);
    });
});
