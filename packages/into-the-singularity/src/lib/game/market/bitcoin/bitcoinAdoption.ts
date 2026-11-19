// Bitcoin adoption and circulating supply decay

import type { MacroState, GameState, Company } from '#lib/game/types.js';
import { BTC_AVAILABLE_SUPPLY, BITCOIN_ADOPTION_FLOOR } from '#lib/game/constants/gameConstants.js';
import { DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K } from '#lib/game/constants/index.js';
import { logisticStep } from '#lib/game/macro/dynamics/odeHelpers.js';
import { getInflationAdjustedBaseline } from '#lib/game/market/baselines.js';
import { isFiatOrTransitional } from '../monetaryStandard';
import { RETURN_BTC_BASELINE_PRICE, MEANINGFUL_BTC_BUYING_MIN_SIMULATION_DAYS } from './constants';
import { getBtcSupplyInfo } from './bitcoinTrading';
import { getEffectiveSimulationPacingDays } from '#lib/game/utils/simulationPacingDays.js';

/** Annual decay rate for BTC circulating supply (lost keys, etc.) */
const BTC_SUPPLY_DECAY_RATE = 0.005; // 0.5% per year

const BTC_ADOPTION_CAP = 100;

/** Price must be at least this ratio above inflation-adjusted baseline to allow accelerated adoption. */
const BTC_ADOPTION_PRICE_ABOVE_BASELINE_THRESHOLD = 1.0;

const BTC_ADOPTION_UTILIZATION_THRESHOLD = 0.23;
const BTC_ADOPTION_UTILIZATION_K_BONUS = 0.0007;
const BTC_ADOPTION_NOISE_SCALE = 0.007;
const BTC_ADOPTION_PASSIVE_NOISE_SCALE = 0.0006;

/**
 * Decay circulating BTC supply to model lost coins.
 * Call annually from macroEconomy.
 */
export function decayBtcCirculatingSupply(macro: MacroState): void {
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    macro.btcCirculatingSupply = Math.max(10_000_000, supply * (1 - BTC_SUPPLY_DECAY_RATE));
}

export function computeAdoptionUtilization(macro: MacroState, companies: Map<string, Company>): number {
    const { scarcityDenom, totalHeld } = getBtcSupplyInfo(macro, companies);
    return scarcityDenom > 0 ? Math.min(1, totalHeld / scarcityDenom) : 0;
}

export function isMeaningfulBitcoinBuying(
    priceAboveBaseline: boolean,
    utilization: number,
    simulationDaysSinceStart?: number
): boolean {
    if (!priceAboveBaseline || utilization < BTC_ADOPTION_UTILIZATION_THRESHOLD) return false;
    if (
        simulationDaysSinceStart !== undefined &&
        simulationDaysSinceStart < MEANINGFUL_BTC_BUYING_MIN_SIMULATION_DAYS
    ) {
        return false;
    }
    return true;
}

export function computeAdoptionGrowthMultiplier(macro: MacroState, meaningfulBuying: boolean): number {
    let growthMultiplier = 1.0;
    if (!meaningfulBuying) return growthMultiplier;
    if (macro.fiatConfidence < 50) {
        growthMultiplier *= 1.8;
    }
    if (macro.activeEvents && macro.activeEvents.length > 0) {
        growthMultiplier *= 1.5;
    }
    if (isFiatOrTransitional(macro.monetaryStandard) && macro.inflationRate > 0.2) {
        growthMultiplier *= 2.7;
    }
    return growthMultiplier;
}

export function computeAdoptionDailyK(
    baseK: number,
    growthMultiplier: number,
    meaningfulBuying: boolean,
    utilization: number,
    random01: () => number
): number {
    let k = baseK * growthMultiplier;
    if (meaningfulBuying) {
        k += BTC_ADOPTION_UTILIZATION_K_BONUS * (utilization - BTC_ADOPTION_UTILIZATION_THRESHOLD);
    }
    const noiseScale = meaningfulBuying ? BTC_ADOPTION_NOISE_SCALE : BTC_ADOPTION_PASSIVE_NOISE_SCALE;
    const boundedNoise = (random01() - 0.5) * 2 * noiseScale;
    return Math.max(0, k + boundedNoise);
}

/**
 * Update Bitcoin adoption via logistic S-curve: dA/dt = k*A*(1-A/100).
 * k uses a low base rate. Macro multipliers and utilization bonus apply only when
 * both (1) BTC price is above inflation-adjusted baseline and (2) utilization
 * (fraction of allocable supply held by companies) is at least the threshold—
 * so adoption stays slow unless players/companies have actually bought meaningful BTC.
 * Under Bitcoin standard adoption is 100 and not updated.
 */
export function updateBitcoinAdoption(macro: MacroState, gameState: GameState): void {
    if (macro.monetaryStandard === 'bitcoin') {
        macro.bitcoinAdoption = BTC_ADOPTION_CAP;
        return;
    }

    const currentPrice = macro.assetPrices?.bitcoin ?? 0;
    const baseline = getInflationAdjustedBaseline(macro, macro.initialBitcoinPrice, RETURN_BTC_BASELINE_PRICE);
    const priceRatio = baseline > 0 ? currentPrice / baseline : 0;
    const priceAboveBaseline = priceRatio >= BTC_ADOPTION_PRICE_ABOVE_BASELINE_THRESHOLD;
    const utilization = computeAdoptionUtilization(macro, gameState.companies);
    const simDays = getEffectiveSimulationPacingDays(gameState);
    const meaningfulBuying = isMeaningfulBitcoinBuying(priceAboveBaseline, utilization, simDays);
    const baseK = gameState.config?.btcPassiveAdoptionDailyK ?? DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K;
    const k = computeAdoptionDailyK(
        baseK,
        computeAdoptionGrowthMultiplier(macro, meaningfulBuying),
        meaningfulBuying,
        utilization,
        Math.random
    );
    const A = Math.max(BITCOIN_ADOPTION_FLOOR, macro.bitcoinAdoption);
    macro.bitcoinAdoption = logisticStep(A, k, BTC_ADOPTION_CAP, 1);
}
