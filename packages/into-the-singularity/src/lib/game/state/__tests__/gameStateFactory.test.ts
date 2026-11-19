import { describe, it, expect } from 'vitest';
import { createInitialGameState, createInitialGameStateFromSlots } from '../gameStateFactory';
import type { GameConfiguration, PlayerSetup, PlayerSlot, PlayerRecord } from '#lib/game/types.js';
import { DEFAULT_AI_STANCE } from '#lib/game/constants/index.js';
import { normalizeGameConfiguration } from '../normalizeGameConfiguration';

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
        inflationVolatilityMultiplier: 1,
        btcPassiveAdoptionDailyK: 0.00042,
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
        expect(state.config).toEqual(normalizeGameConfiguration(config));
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

describe('createInitialGameStateFromSlots', () => {
    it('creates one company per player and sets human vote and AI company flags', () => {
        const config = minimalConfig({ baseTimeRate: 3 });
        const playerSlots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set' },
            { slotIndex: 1, type: 'AI', name: 'AI Corp', difficulty: 'hard' }
        ];
        const players: PlayerRecord[] = [
            { playerId: 'human-1', name: 'Human', slotIndex: 0, isAI: false, joinedAt: 0 },
            { playerId: 'ai-1', name: 'AI', slotIndex: 1, isAI: true, joinedAt: 0 }
        ];
        const playerSetups = new Map<number, PlayerSetup>([[0, minimalPlayerSetup({ companyName: 'Human Corp' })]]);
        const state = createInitialGameStateFromSlots(config, playerSlots, players, playerSetups);
        expect(state.companies.size).toBe(2);
        expect(state.timeControl.playerVotes.get('human-1')).toBe(3);
        const companies = Array.from(state.companies.values());
        const aiCompany = companies.find(c => c.isAI);
        const humanCompany = companies.find(c => !c.isAI);
        expect(aiCompany).toBeDefined();
        expect(aiCompany!.aiDifficulty).toBe('hard');
        expect(aiCompany!.aiStance).toBe(DEFAULT_AI_STANCE);
        expect(humanCompany).toBeDefined();
        expect(players[0].companyId).toBeDefined();
        expect(players[1].companyId).toBeDefined();
    });

    it('sets aiStance from AI slot when provided', () => {
        const config = minimalConfig();
        const playerSlots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set' },
            { slotIndex: 1, type: 'AI', name: 'AI Corp', difficulty: 'easy', stance: 'rd_racer' }
        ];
        const players: PlayerRecord[] = [
            { playerId: 'human-1', name: 'Human', slotIndex: 0, isAI: false, joinedAt: 0 },
            { playerId: 'ai-1', name: 'AI', slotIndex: 1, isAI: true, joinedAt: 0 }
        ];
        const playerSetups = new Map<number, PlayerSetup>([[0, minimalPlayerSetup({ companyName: 'Human Corp' })]]);
        const state = createInitialGameStateFromSlots(config, playerSlots, players, playerSetups);
        const aiCompany = [...state.companies.values()].find(c => c.isAI);
        expect(aiCompany?.aiStance).toBe('rd_racer');
    });

    it('uses preset stance and persists selected aiCompanyPreset', () => {
        const config = minimalConfig();
        const playerSlots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set' },
            {
                slotIndex: 1,
                type: 'AI',
                name: 'Strategy',
                difficulty: 'medium',
                stance: 'diversified',
                aiCompanyPreset: 'strategy'
            }
        ];
        const players: PlayerRecord[] = [
            { playerId: 'human-1', name: 'Human', slotIndex: 0, isAI: false, joinedAt: 0 },
            { playerId: 'ai-1', name: 'AI', slotIndex: 1, isAI: true, joinedAt: 0 }
        ];
        const playerSetups = new Map<number, PlayerSetup>([[0, minimalPlayerSetup({ companyName: 'Human Corp' })]]);
        const state = createInitialGameStateFromSlots(config, playerSlots, players, playerSetups);
        const aiCompany = [...state.companies.values()].find(c => c.isAI);
        expect(aiCompany?.aiCompanyPreset).toBe('strategy');
        expect(aiCompany?.aiStance).toBe('maximalist');
        expect(aiCompany?.portfolio.bitcoin).toBe(800_000);
    });

    it('initializes Tesla preset with treasury bitcoin baseline', () => {
        const config = minimalConfig();
        const playerSlots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set' },
            { slotIndex: 1, type: 'AI', name: 'Tesla', difficulty: 'medium', aiCompanyPreset: 'tesla' }
        ];
        const players: PlayerRecord[] = [
            { playerId: 'human-1', name: 'Human', slotIndex: 0, isAI: false, joinedAt: 0 },
            { playerId: 'ai-1', name: 'Tesla', slotIndex: 1, isAI: true, joinedAt: 0 }
        ];
        const playerSetups = new Map<number, PlayerSetup>([[0, minimalPlayerSetup({ companyName: 'Human Corp' })]]);
        const state = createInitialGameStateFromSlots(config, playerSlots, players, playerSetups);
        const aiCompany = [...state.companies.values()].find(c => c.isAI);
        expect(aiCompany?.aiCompanyPreset).toBe('tesla');
        expect(aiCompany?.portfolio.bitcoin).toBe(11_509);
    });

    it('initializes preset company metrics with real-world-inspired baseline', () => {
        const config = minimalConfig();
        const playerSlots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set' },
            { slotIndex: 1, type: 'AI', name: 'Meta', difficulty: 'medium', aiCompanyPreset: 'meta' }
        ];
        const players: PlayerRecord[] = [
            { playerId: 'human-1', name: 'Human', slotIndex: 0, isAI: false, joinedAt: 0 },
            { playerId: 'ai-1', name: 'Meta', slotIndex: 1, isAI: true, joinedAt: 0 }
        ];
        const playerSetups = new Map<number, PlayerSetup>([[0, minimalPlayerSetup({ companyName: 'Human Corp' })]]);
        const state = createInitialGameStateFromSlots(config, playerSlots, players, playerSetups);
        const aiCompany = [...state.companies.values()].find(c => c.isAI);
        expect(aiCompany?.aiCompanyPreset).toBe('meta');
        expect(aiCompany?.location).toBe('san_francisco');
        expect(aiCompany?.valuation).toBeGreaterThan(1_000_000_000_000);
        expect(aiCompany?.dailyRevenue).toBeGreaterThan(300_000_000);
        expect(aiCompany?.sharePrice).toBe(500);
        expect(aiCompany?.humanEmployees).toBe(79_000);
    });
});
