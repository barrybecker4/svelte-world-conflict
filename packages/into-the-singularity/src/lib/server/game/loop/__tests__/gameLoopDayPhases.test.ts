import { describe, it, expect } from 'vitest';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { createInitialGameState } from '$lib/game/state/gameStateFactory';
import { createMacroSnapshotFromMacro } from '$lib/game/utils/macroSnapshotUtils';
import type { GameConfiguration, PlayerSetup } from '$lib/game/types';
import { executeGameSimulationDay } from '../gameLoopDayPhases';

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

describe('executeGameSimulationDay', () => {
    const simulationRng = new RandomNumberGenerator('game-loop-phases-unit');

    it('invokes afterMacro then afterEvents on a non-Sunday', () => {
        const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
        state.currentDate = new Date(2030, 0, 8);
        state.macroHistory = [
            { date: new Date(state.currentDate), indicators: createMacroSnapshotFromMacro(state.macro) }
        ];
        const initialTick = state.tickCount;
        const seq: string[] = [];
        executeGameSimulationDay({
            state,
            broadcastState: {
                previousSharePriceByCompany: new Map([...state.companies.values()].map(c => [c.id, c.sharePrice])),
                lastSharePriceWarningDayByCompany: new Map()
            },
            ensurePolicyState: () => {},
            simulationRng,
            hooks: {
                afterMacro: () => seq.push('afterMacro'),
                afterEvents: () => seq.push('afterEvents'),
                afterWeekly: () => seq.push('afterWeekly')
            }
        });
        expect(seq).toEqual(['afterMacro', 'afterEvents']);
        expect(state.tickCount).toBe(initialTick + 1);
    });

    it('invokes afterWeekly after ambient events when the tick lands on Sunday', () => {
        const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
        state.currentDate = new Date(2030, 0, 6);
        state.macroHistory = [
            { date: new Date(state.currentDate), indicators: createMacroSnapshotFromMacro(state.macro) }
        ];
        const seq: string[] = [];
        executeGameSimulationDay({
            state,
            broadcastState: {
                previousSharePriceByCompany: new Map([...state.companies.values()].map(c => [c.id, c.sharePrice])),
                lastSharePriceWarningDayByCompany: new Map()
            },
            ensurePolicyState: () => {},
            simulationRng,
            hooks: {
                afterMacro: () => seq.push('afterMacro'),
                afterEvents: () => seq.push('afterEvents'),
                afterWeekly: () => seq.push('afterWeekly')
            }
        });
        expect(seq).toEqual(['afterMacro', 'afterEvents', 'afterWeekly']);
    });

    it('runs runYearlyOnJanFirst before advancing the calendar on January 1', () => {
        const state = createInitialGameState(minimalConfig(), minimalPlayerSetup(), 'player-1');
        state.currentDate = new Date(2035, 0, 1);
        state.macroHistory = [
            { date: new Date(state.currentDate), indicators: createMacroSnapshotFromMacro(state.macro) }
        ];
        let dateWhenYearly: Date | undefined;
        executeGameSimulationDay({
            state,
            broadcastState: {
                previousSharePriceByCompany: new Map([...state.companies.values()].map(c => [c.id, c.sharePrice])),
                lastSharePriceWarningDayByCompany: new Map()
            },
            ensurePolicyState: () => {},
            simulationRng,
            runYearlyOnJanFirst: () => {
                dateWhenYearly = new Date(state.currentDate.getTime());
            }
        });
        expect(dateWhenYearly?.getFullYear()).toBe(2035);
        expect(dateWhenYearly?.getMonth()).toBe(0);
        expect(dateWhenYearly?.getDate()).toBe(1);
        expect(state.currentDate.getFullYear()).toBe(2035);
        expect(state.currentDate.getMonth()).toBe(0);
        expect(state.currentDate.getDate()).toBe(2);
    });
});
