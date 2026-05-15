import type { BlackSwanEvent, GameState } from '../types';
import {
    BTC_TRANSITION_HYPERINFLATION_ROLL_MULTIPLIER,
    getBtcTransitionInflationReliefTier
} from '../macro/btcTransitionInflationRelief';

const AUSTERITY_INFLATION_FLOOR = 0.15;
const AUSTERITY_MULTIPLIER_CAP = 4;
const AUSTERITY_SLOPE = 10;

const HYPERINFLATION_INFLATION_FLOOR = 0.2;
const HYPERINFLATION_MULTIPLIER_CAP = 10;
const HYPERINFLATION_SLOPE = 30;
const HYPERINFLATION_AUSTERITY_DISCOUNT = 0.5;

export function getInflationBasedProbabilityMultiplier(event: BlackSwanEvent, state: GameState): number {
    if (event.id === 'austerity') {
        return getAusterityMultiplier(state.macro.inflationRate);
    }
    if (event.id === 'hyperinflation') {
        return getHyperinflationMultiplier(state);
    }
    return 1;
}

function getAusterityMultiplier(inflationRate: number): number {
    if (inflationRate <= AUSTERITY_INFLATION_FLOOR) return 1;
    const excess = inflationRate - AUSTERITY_INFLATION_FLOOR;
    const multiplier = 1 + excess * AUSTERITY_SLOPE;
    return Math.min(AUSTERITY_MULTIPLIER_CAP, multiplier);
}

function getHyperinflationMultiplier(state: GameState): number {
    const inflationRate = state.macro.inflationRate;
    if (inflationRate < HYPERINFLATION_INFLATION_FLOOR) return 1;
    const excess = inflationRate - HYPERINFLATION_INFLATION_FLOOR;
    let multiplier = 1 + excess * HYPERINFLATION_SLOPE;
    multiplier = Math.min(HYPERINFLATION_MULTIPLIER_CAP, multiplier);
    const hasAusterity = (state.macro.occurredEventIds ?? []).includes('austerity');
    if (hasAusterity) {
        multiplier *= HYPERINFLATION_AUSTERITY_DISCOUNT;
    }
    const reliefTier = getBtcTransitionInflationReliefTier(state.macro);
    if (reliefTier !== 'none') {
        multiplier *= BTC_TRANSITION_HYPERINFLATION_ROLL_MULTIPLIER[reliefTier];
    }
    return multiplier;
}
