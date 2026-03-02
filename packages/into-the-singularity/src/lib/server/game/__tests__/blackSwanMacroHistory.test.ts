import { describe, it, expect } from 'vitest';
import { createInitialGameState } from '$lib/game/state/gameStateFactory';
import { BLACK_SWAN_EVENTS } from '$lib/game/events/eventCatalog';
import { applyPrimaryEffectsForEvent } from '$lib/game/events/eventEffects';
import { updateLastSnapshotAfterEvents } from '../MacroHistoryManager';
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
            stockIndex: 1000,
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

describe('black swan macro history', () => {
    it('updateLastSnapshotAfterEvents updates last entry with post-event asset prices', () => {
        const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
        state.currentDate = new Date('2030-02-15');
        // Seed a pre-event entry (as recordSnapshot does in the real game loop before events fire)
        state.macroHistory = [
            {
                date: new Date(state.currentDate),
                indicators: {
                    gdpGrowthRate: 0,
                    globalGdp: state.macro.globalGdp ?? 1e14,
                    inflationRate: 0,
                    unemploymentRate: 0,
                    interestRate: 0,
                    debtToGdp: 1,
                    marketSentiment: 0.5,
                    bitcoinAdoption: 0,
                    fiatConfidence: 50,
                    btcDeflationRate: 0,
                    aiWorkforcePercentage: 0,
                    assetPrices: { stockIndex: 1000, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 100 },
                    companySharePrices: {}
                }
            }
        ];

        const majorWar = BLACK_SWAN_EVENTS.find(e => e.id === 'major_war');
        if (!majorWar) throw new Error('major_war event not found');
        applyPrimaryEffectsForEvent(majorWar, state);
        updateLastSnapshotAfterEvents(state);

        // Entry count stays at 1 (no new entry created — only updated in-place)
        expect(state.macroHistory.length).toBe(1);
        const last = state.macroHistory[state.macroHistory.length - 1];
        expect(last.indicators.assetPrices?.stockIndex).toBe(750);
        expect(last.indicators.assetPrices?.gold).toBe(2200);
    });

    it('same-day macro history entry is overwritten with post-event snapshot when it exists', () => {
        const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
        state.currentDate = new Date('2030-02-15');
        state.macroHistory = [
            {
                date: new Date(state.currentDate),
                indicators: {
                    gdpGrowthRate: 0,
                    globalGdp: state.macro.globalGdp ?? 1e14,
                    inflationRate: 0,
                    unemploymentRate: 0,
                    interestRate: 0,
                    debtToGdp: 1,
                    marketSentiment: 0.5,
                    bitcoinAdoption: 0,
                    fiatConfidence: 50,
                    btcDeflationRate: 0,
                    aiWorkforcePercentage: 0,
                    assetPrices: {
                        stockIndex: 1000,
                        bondIndex: 100,
                        gold: 2000,
                        bitcoin: 50000,
                        realEstate: 100
                    },
                    companySharePrices: {}
                }
            }
        ];

        const majorWar = BLACK_SWAN_EVENTS.find(e => e.id === 'major_war');
        if (!majorWar) throw new Error('major_war event not found');
        applyPrimaryEffectsForEvent(majorWar, state);
        updateLastSnapshotAfterEvents(state);

        expect(state.macroHistory.length).toBe(1);
        expect(state.macroHistory[0].indicators.assetPrices?.stockIndex).toBe(750);
        expect(state.macroHistory[0].indicators.assetPrices?.gold).toBe(2200);
    });
});
