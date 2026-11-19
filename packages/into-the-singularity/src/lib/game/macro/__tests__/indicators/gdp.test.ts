import { describe, expect, it } from 'vitest';
import type { ActiveEvent } from '#lib/game/types.js';
import {
    calculateAIWorkforcePercentage,
    calculateAggregateWealth,
    getMaxGdpGrowthCap,
    updateGDPGrowth
} from '../../macroIndicators';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    GDP_VELOCITY_AT_BTC_TRANSITION,
    GDP_VELOCITY_MAX_EXTRA_FROM_AI
} from '../../../constants/gameConstants';
import { BASE_ASSET_PRICES, createGameState, createMacroState } from '../helpers/macroTestUtils';

function createGdpMacro(overrides: Parameters<typeof createMacroState>[0] = {}) {
    return createMacroState({
        effectiveInterestRate: 0.03,
        interestRateHistory: [0.03],
        previousAggregateWealth: 0,
        aggregateWealth: 0,
        wealthChangeRate: 0,
        assetPrices: { ...BASE_ASSET_PRICES },
        globalGdp: 100_000_000_000_000,
        aiProductivityGain: 0,
        ...overrides
    });
}

describe('updateGDPGrowth', () => {
    it('yields higher growth with milestones and AI gain than the baseline case', () => {
        const baselineMacro = createGdpMacro();
        updateGDPGrowth(baselineMacro, createGameState(baselineMacro));

        const withTechnology = createGdpMacro({
            achievedMilestones: ['fusion', 'ai_workers_viable', 'advanced_batteries'],
            yearsElapsed: 5,
            aiProductivityGain: 0.04
        });
        updateGDPGrowth(withTechnology, createGameState(withTechnology));

        expect(withTechnology.gdpGrowthRate).toBeGreaterThan(baselineMacro.gdpGrowthRate);
    });

    it('increases nominal GDP over repeated quarters with positive tech bias', () => {
        const macro = createGdpMacro({
            achievedMilestones: ['fusion', 'ai_workers_viable'],
            yearsElapsed: 3,
            aiProductivityGain: 0.03
        });
        const initialGdp = macro.globalGdp;

        for (let quarter = 0; quarter < 8; quarter += 1) {
            macro.previousAggregateWealth = macro.aggregateWealth;
            updateGDPGrowth(macro, createGameState(macro));
        }

        expect(macro.globalGdp).toBeGreaterThan(initialGdp * 1.05);
    });

    it('applies sustained negative gdp_change from active events to globalGdp compounding', () => {
        const currentDate = new Date('2028-06-01');
        const futureEnd = new Date('2035-01-01');
        const gdpEffect = { type: 'gdp_change' as const, absolute: -0.5, description: '' };
        const activeEvent: ActiveEvent = {
            id: 'nuclear_war_collapse',
            name: 'Collapse',
            description: '',
            startDate: new Date('2028-01-01'),
            endDate: futureEnd,
            severity: 5,
            appliedEffects: [gdpEffect]
        };
        const macro = createGdpMacro({ activeEvents: [activeEvent] });
        const baseline = createGdpMacro({ activeEvents: [] });

        const stateWith = createGameState(macro, { currentDate });
        const stateBaseline = createGameState(baseline, { currentDate });

        updateGDPGrowth(macro, stateWith);
        updateGDPGrowth(baseline, stateBaseline);

        expect(macro.globalGdp).toBeLessThan(baseline.globalGdp);
        expect(macro.gdpGrowthRate).toBeLessThanOrEqual(baseline.gdpGrowthRate);
    });

    it('caps bitcoin GDP by allocable supply and effective velocity', () => {
        const supply = BTC_AVAILABLE_SUPPLY;
        const allocableSupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const macro = createGdpMacro({
            monetaryStandard: 'bitcoin',
            globalGdpBtc: 1e12,
            btcCirculatingSupply: supply,
            globalAIPopulation: {
                total: 80_000_000,
                byTier: { assistant: 0, worker: 80_000_000, manager: 0, executive: 0 }
            }
        });

        const aiShare = calculateAIWorkforcePercentage(macro);
        const effectiveVelocity = GDP_VELOCITY_AT_BTC_TRANSITION + GDP_VELOCITY_MAX_EXTRA_FROM_AI * Math.sqrt(aiShare);
        const maximumBitcoinGdp = allocableSupply * effectiveVelocity;

        updateGDPGrowth(macro, createGameState(macro));

        expect(macro.globalGdpBtc).toBeLessThanOrEqual(maximumBitcoinGdp * 1.001);
        expect(macro.globalGdpBtc).toBeGreaterThan(0);
    });

    it('initializes globalGdpBtc from USD GDP when unset under Bitcoin standard', () => {
        const macro = createGdpMacro({
            monetaryStandard: 'bitcoin',
            globalGdpBtc: undefined,
            btcPerDollarAtTransition: 1e-8
        });
        expect(macro.globalGdpBtc).toBeUndefined();
        updateGDPGrowth(macro, createGameState(macro));
        expect(macro.globalGdpBtc).toBeDefined();
        expect(macro.globalGdpBtc).toBeGreaterThan(0);
    });
});

describe('calculateAggregateWealth', () => {
    it('uses household share weights for each asset class', () => {
        const macro = createMacroState({
            assetPrices: {
                stockIndex: 100,
                bondIndex: 100,
                gold: 100,
                bitcoin: 100,
                realEstate: 100
            }
        });

        const wealth = calculateAggregateWealth(macro);

        expect(wealth).toBeGreaterThan(0);
        expect(wealth).toBe((100 * 0.5 + 100 * 0.3 + 100 * 0.8 + 100 * 0.2 + 100 * 0.2) * 1_000_000);
    });
});

describe('getMaxGdpGrowthCap', () => {
    it('returns the base cap without AI workforce or singularity milestones', () => {
        const macro = createMacroState({
            globalAIPopulation: {
                total: 0,
                byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 }
            },
            achievedMilestones: []
        });

        expect(getMaxGdpGrowthCap(macro)).toBe(0.1);
    });

    it('increases with singularity milestones', () => {
        const baseline = createMacroState({ achievedMilestones: [] });
        const withAgi = createMacroState({ achievedMilestones: ['agi'] });
        expect(getMaxGdpGrowthCap(withAgi)).toBeGreaterThan(getMaxGdpGrowthCap(baseline));
    });
});
