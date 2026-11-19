import { describe, it, expect } from 'vitest';
import { createInitialGameState } from '#lib/game/state/gameStateFactory.js';
import { BLACK_SWAN_EVENTS } from '#lib/game/events/eventCatalog.js';
import { applyPrimaryEffectsForEvent } from '#lib/game/events/eventEffects.js';
import { updateLastSnapshotAfterEvents } from '../macro/MacroHistoryManager';
import type { GameConfiguration, PlayerSetup } from '#lib/game/types.js';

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

describe('black swan macro history', () => {
    it('preserves initial bootstrap entry (single entry) and does not overwrite with post-event snapshot', () => {
        const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
        state.currentDate = new Date('2030-02-15');
        state.tickCount = 1;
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
                    assetPrices: { stockIndex: 1000, bondIndex: 100, gold: 2000, bitcoin: 80000, realEstate: 100 },
                    companySharePrices: {}
                }
            }
        ];

        const majorWar = BLACK_SWAN_EVENTS.find(e => e.id === 'major_war');
        if (!majorWar) throw new Error('major_war event not found');
        applyPrimaryEffectsForEvent(majorWar, state);
        updateLastSnapshotAfterEvents(state);

        expect(state.macroHistory.length).toBe(1);
        expect(state.macroHistory[0].indicators.assetPrices?.bitcoin).toBe(80000);
    });

    it('updateLastSnapshotAfterEvents updates last entry with post-event asset prices', () => {
        const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
        state.currentDate = new Date('2030-02-15');
        state.tickCount = 1;
        // Seed two entries so the last one is updated (single entry on tick 0 is preserved as initial bootstrap)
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
            },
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

        expect(state.macroHistory.length).toBe(2);
        const last = state.macroHistory[state.macroHistory.length - 1];
        expect(last.indicators.assetPrices?.stockIndex).toBe(750);
        expect(last.indicators.assetPrices?.gold).toBe(2200);
    });

    it('same-day macro history entry is overwritten with post-event snapshot when it exists', () => {
        const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
        state.currentDate = new Date('2030-02-15');
        state.tickCount = 1;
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
            },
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

        expect(state.macroHistory.length).toBe(2);
        expect(state.macroHistory[1].indicators.assetPrices?.stockIndex).toBe(750);
        expect(state.macroHistory[1].indicators.assetPrices?.gold).toBe(2200);
    });

    it('adds new entry for today when last entry date is not same day (event at correct date on charts)', () => {
        const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
        state.currentDate = new Date('2030-02-15');
        state.tickCount = 1;
        const lastEntryDate = new Date('2030-02-01');
        state.macroHistory = [
            {
                date: new Date('2030-01-15'),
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
            },
            {
                date: lastEntryDate,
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

        expect(state.macroHistory.length).toBe(3);
        const newLast = state.macroHistory[2];
        expect(new Date(newLast.date).getTime()).toBe(state.currentDate.getTime());
        expect(newLast.indicators.assetPrices?.stockIndex).toBe(750);
        expect(newLast.indicators.assetPrices?.gold).toBe(2200);
        expect(state.macroHistory[1].indicators.assetPrices?.stockIndex).toBe(1000);
    });
});
