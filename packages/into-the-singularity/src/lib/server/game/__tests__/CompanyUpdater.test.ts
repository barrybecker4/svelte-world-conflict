import { describe, it, expect } from 'vitest';
import { updateCompany } from '../CompanyUpdater';
import type { Company, GameState } from '$lib/game/types';
import { createInitialGameState } from '$lib/game/state/gameStateFactory';
import type { GameConfiguration, PlayerSetup } from '$lib/game/types';

function minimalConfig(overrides: Partial<GameConfiguration> = {}): GameConfiguration {
    return {
        maxPlayers: 4,
        aiPlayerCount: 0,
        aiDifficulty: 'medium',
        startDate: new Date('2030-01-01'),
        endCondition: { type: 'lastPlayerStanding' },
        baseTimeRate: 1,
        startingTier: 'seed',
        startingCapitalRange: [0, 0],
        startingEmployeeRange: [0, 0],
        initialAssetPrices: {
            stockIndex: 100,
            bondIndex: 100,
            goldPerOz: 2000,
            bitcoinPrice: 50000,
            realEstateIndex: 100
        },
        blackSwanMultiplier: 1,
        wealthWeight: 0.7,
        humanityWeight: 0.3,
        ...overrides
    } as GameConfiguration;
}

function minimalSetup(overrides: Partial<PlayerSetup> = {}): PlayerSetup {
    return {
        companyName: 'Test Co',
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'seed',
        ...overrides
    };
}

describe('updateCompany', () => {
    it('leaves company bankrupt and does not append another bankruptcy event', () => {
        const config = minimalConfig();
        const state = createInitialGameState(config, minimalSetup(), 'player-1');
        const company = Array.from(state.companies.values())[0];
        company.status = 'bankrupt';
        company.valuation = 0;
        company.sharePrice = 0;
        const eventLogLenBefore = state.eventLog.length;

        updateCompany(company, state);

        expect(company.status).toBe('bankrupt');
        expect(company.valuation).toBe(0);
        expect(company.sharePrice).toBe(0);
        expect(state.eventLog.length).toBe(eventLogLenBefore);
    });
});
