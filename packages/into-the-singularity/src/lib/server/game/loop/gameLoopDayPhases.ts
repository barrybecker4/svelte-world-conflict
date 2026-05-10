/**
 * Explicit phase ordering for one simulated calendar day (systems-thinking Phase 1).
 * See docs/06-SYSTEM-MODEL.md for stock/flow context.
 */

import type { RandomNumberGenerator } from 'multiplayer-framework/shared';

import type { GameState } from '$lib/game/types';
import { getDayOfYear } from '$lib/game/utils/dateUtils';
import { processWeeklyUpdates } from '../weekly/WeeklyUpdateProcessor';
import { updateGlobalPopulation } from '$lib/game/macro/macroPopulation';
import { generatePeriodicEvents } from './EventGenerator';
import {
    clampBitcoinStandardPortfolioNotional,
    ensureBitcoinStandardPortfolioSanity,
    ensureBitcoinStandardFinancialSanity
} from './bitcoinStandardSanity';
import { updateCompaniesDaily } from './gameLoopDailyCompanies';
import type { SharePriceBroadcastState } from './gameLoopDailyCompanies';
import { advanceMacroPipeline } from './gameLoopMacroFacade';

/** Named steps for documentation, tests, and future per-phase invariants. */
export enum SimulationDayPhase {
    BitcoinSanity = 'bitcoin_sanity',
    MacroPipeline = 'macro_pipeline',
    CompaniesDaily = 'companies_daily',
    PeriodicAmbientEvents = 'periodic_ambient_events',
    WeeklyAndPopulation = 'weekly_and_population',
    PostUpdateBitcoinSanity = 'post_update_bitcoin_sanity',
    YearlyRollup = 'yearly_rollup',
    CalendarAdvance = 'calendar_advance'
}

export interface SimulationPhaseHooks {
    /** After {@link advanceMacroPipeline} (black swans, milestones, macro snapshots). */
    afterMacro?(state: GameState): void;
    /** After {@link generatePeriodicEvents} (ambient world / bulletin roll; not macro black swans). */
    afterEvents?(state: GameState): void;
    /** After Sunday {@link processWeeklyUpdates} and {@link updateGlobalPopulation}. */
    afterWeekly?(state: GameState): void;
}

export interface ExecuteGameSimulationDayParams {
    state: GameState;
    broadcastState: SharePriceBroadcastState;
    simulationRng: RandomNumberGenerator;
    hooks?: SimulationPhaseHooks | undefined;
    /** Invoked when the tick’s calendar date is January 1 (before advancing the date). */
    runYearlyOnJanFirst?: (() => void) | undefined;
}

/**
 * Mutates `state` for one game day: macro pipeline, companies, ambient events, optional weekly/yearly, then `currentDate` + `tickCount`.
 * Caller must apply the policy-pause check before invoking when humans may block the tick. Policy
 * state structures are normalized by `GameLoop` once at construction, so phases can assume they exist.
 */
export function executeGameSimulationDay(params: ExecuteGameSimulationDayParams): void {
    const { state, broadcastState, hooks, runYearlyOnJanFirst, simulationRng } = params;
    const currentDate = state.currentDate;

    const enforceBitcoinStandardSanity = (): void => {
        ensureBitcoinStandardPortfolioSanity(state);
        clampBitcoinStandardPortfolioNotional(state);
        ensureBitcoinStandardFinancialSanity(state);
        clampBitcoinStandardPortfolioNotional(state);
    };

    runPhase(SimulationDayPhase.BitcoinSanity, enforceBitcoinStandardSanity);

    runPhase(SimulationDayPhase.MacroPipeline, () => {
        advanceMacroPipeline(state, simulationRng);
        hooks?.afterMacro?.(state);
    });

    runPhase(SimulationDayPhase.CompaniesDaily, () => {
        updateCompaniesDaily(state, broadcastState);
    });

    runPhase(SimulationDayPhase.PeriodicAmbientEvents, () => {
        generatePeriodicEvents(state, simulationRng);
        hooks?.afterEvents?.(state);
    });

    const dayOfWeek = currentDate.getDay();
    runPhase(SimulationDayPhase.WeeklyAndPopulation, () => {
        if (dayOfWeek !== 0) return;
        processWeeklyUpdates(state);
        updateGlobalPopulation(state.macro, currentDate);
        hooks?.afterWeekly?.(state);
    });

    runPhase(SimulationDayPhase.PostUpdateBitcoinSanity, enforceBitcoinStandardSanity);

    const dayOfYear = getDayOfYear(currentDate);
    runPhase(SimulationDayPhase.YearlyRollup, () => {
        if (dayOfYear !== 1) return;
        runYearlyOnJanFirst?.();
    });

    runPhase(SimulationDayPhase.CalendarAdvance, () => {
        const nextDate = new Date(currentDate);
        nextDate.setDate(nextDate.getDate() + 1);
        state.currentDate = nextDate;
        state.tickCount++;
    });
}

/** Future seam for per-phase metrics, invariants, or tracing; currently delegates to `fn`. */
function runPhase(_phase: SimulationDayPhase, fn: () => void): void {
    fn();
}
