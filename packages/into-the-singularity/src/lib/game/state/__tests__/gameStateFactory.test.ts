import { describe, it, expect } from 'vitest';
import { createInitialGameState } from '../gameStateFactory';
import type { GameConfiguration, PlayerSetup } from '$lib/game/types';

function minimalConfig(overrides: Partial<GameConfiguration> = {}): GameConfiguration {
    return {
        maxPlayers: 4,
        aiPlayerCount: 0,
        aiDifficulty: 'medium',
        startDate: new Date('2030-01-01'),
        endCondition: { type: 'lastPlayerStanding' },
        baseTimeRate: 1,
        startingTier: 'small',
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

function minimalPlayerSetup(overrides: Partial<PlayerSetup> = {}): PlayerSetup {
    return {
        companyName: 'Test Corp',
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'medium',
        ...overrides
    };
}

describe('createInitialGameState', () => {
    it('returns state with one company, empty proposals, and config', () => {
        const config = minimalConfig();
        const setup = minimalPlayerSetup();
        const state = createInitialGameState(config, setup, 'player-1');
        expect(state.companies.size).toBe(1);
        expect(state.proposals.size).toBe(0);
        expect(state.config).toBe(config);
        expect(state.currentDate).toEqual(config.startDate);
        expect(state.alliances).toEqual([]);
    });

    it('sets initial timeControl vote for player', () => {
        const config = minimalConfig({ baseTimeRate: 5 });
        const setup = minimalPlayerSetup();
        const state = createInitialGameState(config, setup, 'player-1');
        expect(state.timeControl.baseRate).toBe(5);
        expect(state.timeControl.playerVotes.get('player-1')).toBe(5);
    });

    it('initializes macro with wealth baseline from asset prices', () => {
        const config = minimalConfig();
        const setup = minimalPlayerSetup();
        const state = createInitialGameState(config, setup, 'player-1');
        expect(typeof state.macro.aggregateWealth).toBe('number');
        expect(state.macro.aggregateWealth).toBe(state.macro.previousAggregateWealth);
        expect(state.macro.aggregateWealth).toBeGreaterThan(0);
    });
});
