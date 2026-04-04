import {
    HALVING_YEARS,
    BASE_HALVING_BOOST,
    HALVING_BOOST_YEARS_CAP,
    HALVING_CYCLE_PHASE_THRESHOLD_YEARS,
    HALVING_EARLY_PHASE_INTERCEPT,
    HALVING_EARLY_PHASE_SLOPE,
    HALVING_LATE_PHASE_INTERCEPT,
    HALVING_LATE_PHASE_DECAY,
    HALVING_DIMINISHING_PER_INDEX
} from './constants';

export function findLastHalvingYearAndIndex(gameYear: number): { lastHalvingYear: number; halvingIndex: number } {
    let lastHalvingYear = HALVING_YEARS[0];
    let halvingIndex = 0;
    for (let i = 0; i < HALVING_YEARS.length; i++) {
        if (HALVING_YEARS[i] <= gameYear) {
            lastHalvingYear = HALVING_YEARS[i];
            halvingIndex = i;
        } else break;
    }
    return { lastHalvingYear, halvingIndex };
}

/**
 * Halving cycle boost: block rewards halve ~every 4 years; effect diminishes over time.
 */
export function getHalvingCycleBoost(gameYear: number): number {
    const { lastHalvingYear, halvingIndex } = findLastHalvingYearAndIndex(gameYear);
    const yearsSinceHalving = gameYear - lastHalvingYear;
    if (yearsSinceHalving > HALVING_BOOST_YEARS_CAP) return 0;
    const cyclePhase =
        yearsSinceHalving < HALVING_CYCLE_PHASE_THRESHOLD_YEARS
            ? HALVING_EARLY_PHASE_INTERCEPT + yearsSinceHalving * HALVING_EARLY_PHASE_SLOPE
            : Math.max(0, HALVING_LATE_PHASE_INTERCEPT - yearsSinceHalving * HALVING_LATE_PHASE_DECAY);
    const diminishingFactor = 1 / (1 + halvingIndex * HALVING_DIMINISHING_PER_INDEX);
    return BASE_HALVING_BOOST * Math.max(0, cyclePhase) * diminishingFactor;
}
