import { describe, it, expect } from 'vitest';
import { createInitialGameState } from '#lib/game/state/gameStateFactory.js';
import { BLACK_SWAN_EVENTS } from '#lib/game/events/eventCatalog.js';
import { activateEvent } from '#lib/game/events/processor/core.js';
import {
    applyGradualMultiYearActivationEffects,
    runGradualMultiYearQuarterlySlices
} from '#lib/game/events/processor/multiYearGradualBlackSwan.js';
import { resolveYearsRandomDuration } from '#lib/game/utils/dateUtils.js';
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

describe('multiYearGradualBlackSwan', () => {
    it('activateEvent resolves years_random, sets gradual quarter budget and ramp flags', () => {
        const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
        state.currentDate = new Date('2030-06-15');
        const climate = BLACK_SWAN_EVENTS.find(e => e.id === 'climate_catastrophe');
        if (!climate) throw new Error('climate_catastrophe missing');

        activateEvent(state, climate, undefined, () => 0);

        const ae = state.macro.activeEvents[0];
        expect(ae.id).toBe('climate_catastrophe');
        expect(ae.resolvedDurationYears).toBe(3);
        expect(ae.gradualSliceQuartersTotal).toBe(12);
        expect(ae.gradualSliceQuartersApplied).toBe(0);
        expect(ae.rampLinearEaseIn).toBe(true);
        expect(ae.endDate).not.toBeNull();
    });

    it('runGradualMultiYearQuarterlySlices applies one population slice and increments progress', () => {
        const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
        state.currentDate = new Date('2030-06-15');
        const climate = BLACK_SWAN_EVENTS.find(e => e.id === 'climate_catastrophe');
        if (!climate) throw new Error('climate_catastrophe missing');

        activateEvent(state, climate, undefined, () => 0);
        const popBefore = state.macro.globalPopulation;

        runGradualMultiYearQuarterlySlices(state.macro, state);

        expect(state.macro.activeEvents[0].gradualSliceQuartersApplied).toBe(1);
        expect(state.macro.globalPopulation).toBeLessThan(popBefore!);
    });

    it('major_war activation applies structural regime shift with resolved duration years', () => {
        const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
        state.currentDate = new Date('2030-06-15');
        const majorWar = BLACK_SWAN_EVENTS.find(e => e.id === 'major_war');
        if (!majorWar) throw new Error('major_war missing');

        const rng = () => 0;
        const { yearsPicked } = resolveYearsRandomDuration(majorWar.duration, rng);
        expect(yearsPicked).not.toBeNull();

        const active = activateEvent(state, majorWar, undefined, rng);
        expect(active.resolvedDurationYears).toBe(yearsPicked);

        applyGradualMultiYearActivationEffects(majorWar, state, active);
        const shift = state.macro.structuralRegimeShifts?.major_war;
        expect(shift).toBeDefined();
        expect(shift!.durationYears).toBe(yearsPicked);
        expect(shift!.remainingYears).toBe(yearsPicked);
    });
});
