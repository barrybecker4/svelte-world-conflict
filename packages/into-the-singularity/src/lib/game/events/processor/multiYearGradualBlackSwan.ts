import type { BlackSwanEvent, GameState, MacroState } from '../../types';
import type { ActiveEvent, EventEffect } from '../../types/events';
import { BLACK_SWAN_EVENTS } from '../eventCatalog';
import { applyEventEffect } from '../eventEffectHandlers';
import { applyStructuralRegimeShift } from '../effectHandlers/structuralRegimeEffectHandlers';
import { applyStockFactorForEffect, applyTechProgressEventFactorForEffect } from '../eventEffects';

export const MULTI_YEAR_GRADUAL_EVENT_IDS = new Set<string>([
    'climate_catastrophe',
    'resource_depletion',
    'major_war',
    'nuclear_war_limited',
    'nuclear_war_collapse',
    'societal_collapse',
    'lost_generation_dark_age',
    'genocide_unwanted_demographics'
]);

export function isMultiYearGradualEventId(id: string): boolean {
    return MULTI_YEAR_GRADUAL_EVENT_IDS.has(id);
}

function perSliceFactor(totalFactor: number, n: number): number {
    return Math.pow(totalFactor, 1 / n);
}

function perSliceAbsolute(totalAbs: number, n: number): number {
    return totalAbs / n;
}

/** For handlers that apply multiplicative (1 + absolute) population-style changes. */
function perSliceMultiplicativeDelta(totalAbs: number, n: number): number {
    return Math.pow(1 + totalAbs, 1 / n) - 1;
}

function applyQuarterlyPrimarySlice(
    effect: EventEffect,
    nQuarters: number,
    eventId: string,
    macro: MacroState,
    currentDate: Date,
    isFirstSlice: boolean
): void {
    const n = nQuarters;
    switch (effect.type) {
        case 'gdp_change':
        case 'fiat_confidence_change':
            return;
        case 'stock_change': {
            const f = perSliceFactor(effect.factor, n);
            const sliced = { ...effect, factor: f };
            applyEventEffect(sliced, macro, { currentDate });
            applyStockFactorForEffect(sliced, eventId, macro);
            return;
        }
        case 'tech_progress_event_factor': {
            const f = perSliceFactor(effect.factor, n);
            const sliced = { ...effect, factor: f };
            applyTechProgressEventFactorForEffect(sliced, eventId, macro);
            return;
        }
        case 'population_change': {
            const abs = perSliceMultiplicativeDelta(effect.absolute, n);
            applyEventEffect({ ...effect, absolute: abs }, macro, { currentDate });
            return;
        }
        case 'unemployment_change':
        case 'inflation_change':
        case 'fear_index_change':
        case 'market_sentiment_change':
        case 'political_stability_change':
        case 'life_expectancy_change':
        case 'debt_to_gdp_change':
        case 'bitcoin_adoption_change':
        case 'regulatory_change': {
            const abs = perSliceAbsolute((effect as { absolute: number }).absolute, n);
            applyEventEffect({ ...effect, absolute: abs } as EventEffect, macro, { currentDate });
            return;
        }
        case 'bitcoin_price_change': {
            const f = perSliceFactor((effect as { factor: number }).factor, n);
            applyEventEffect({ ...effect, factor: f } as EventEffect, macro, { currentDate });
            return;
        }
        case 'ai_adoption_change': {
            const abs = perSliceMultiplicativeDelta((effect as { absolute: number }).absolute, n);
            applyEventEffect({ ...effect, absolute: abs } as EventEffect, macro, { currentDate });
            return;
        }
        case 'energy_cost_change':
        case 'industry_tam_multiply':
        case 'asset_price_change': {
            const f = perSliceFactor((effect as { factor: number }).factor, n);
            applyEventEffect({ ...effect, factor: f } as EventEffect, macro, { currentDate });
            return;
        }
        case 'industry_tam_collapse':
            if (isFirstSlice) {
                applyEventEffect(effect, macro, { currentDate });
            }
            return;
        case 'structural_regime_shift':
            return;
        case 'tech_milestone_unlock':
            if (isFirstSlice) {
                applyEventEffect(effect, macro, { currentDate });
            }
            return;
        case 'gold_baseline_to_current':
            if (isFirstSlice) {
                applyEventEffect(effect, macro, { currentDate });
            }
            return;
        default:
            return;
    }
}

/** Apply only immediate activation hooks; deferred primaries are spread across quarters. */
export function applyGradualMultiYearActivationEffects(
    event: BlackSwanEvent,
    state: GameState,
    activeEvent: ActiveEvent
): void {
    const { macro } = state;
    const years = activeEvent.resolvedDurationYears ?? 5;

    for (const effect of event.primaryEffects) {
        if (effect.type === 'structural_regime_shift' && event.id === 'major_war') {
            const payload = effect.structuralRegimeShift;
            if (!payload) continue;
            applyStructuralRegimeShift(
                {
                    type: 'structural_regime_shift',
                    target: effect.target,
                    description: effect.description,
                    structuralRegimeShift: {
                        ...payload,
                        durationYears: years
                    }
                },
                macro,
                effect.target
            );
        }
    }
}

export function runGradualMultiYearQuarterlySlices(macro: MacroState, gameState: GameState): void {
    const currentDate = gameState.currentDate;
    for (const activeEvent of macro.activeEvents ?? []) {
        if (!isMultiYearGradualEventId(activeEvent.id)) continue;
        const total = activeEvent.gradualSliceQuartersTotal;
        const done = activeEvent.gradualSliceQuartersApplied ?? 0;
        if (total == null || done >= total) continue;

        const def = BLACK_SWAN_EVENTS.find(e => e.id === activeEvent.id);
        if (!def) continue;

        const isFirstSlice = done === 0;
        for (const effect of def.primaryEffects) {
            applyQuarterlyPrimarySlice(effect, total, activeEvent.id, macro, currentDate, isFirstSlice);
        }

        activeEvent.gradualSliceQuartersApplied = done + 1;
    }
}
