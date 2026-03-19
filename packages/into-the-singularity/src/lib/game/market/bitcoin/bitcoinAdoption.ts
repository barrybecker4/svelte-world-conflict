// Bitcoin adoption and circulating supply decay

import type { MacroState, GameState } from '$lib/game/types';
import {
    BTC_AVAILABLE_SUPPLY,
    BITCOIN_ADOPTION_FLOOR,
    EXTERNAL_BTC_HOLDING_FRACTION
} from '$lib/game/constants/gameConstants';
import { logisticStep } from '$lib/game/macro/dynamics/odeHelpers';
import { getInflationAdjustedBaseline } from '$lib/game/market/baselines';
import { isFiatOrTransitional } from '../monetaryStandard';
import { getBtcSupplyInfo } from './bitcoinTrading';

/** Annual decay rate for BTC circulating supply (lost keys, etc.) */
const BTC_SUPPLY_DECAY_RATE = 0.005; // 0.5% per year

/** Daily growth rate for logistic dA/dt = k*A*(1-A/100). Kept low so passive adoption is slow when no one is buying. */
const LOGISTIC_BASE_DAILY_K = 0.00027;
const BTC_ADOPTION_CAP = 100;

/** Price must be at least this ratio above inflation-adjusted baseline to allow accelerated adoption. */
const BTC_ADOPTION_PRICE_ABOVE_BASELINE_THRESHOLD = 1.0;

/**
 * Decay circulating BTC supply to model lost coins.
 * Call annually from macroEconomy.
 */
export function decayBtcCirculatingSupply(macro: MacroState): void {
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    macro.btcCirculatingSupply = Math.max(10_000_000, supply * (1 - BTC_SUPPLY_DECAY_RATE));
}

const BTC_ADOPTION_UTILIZATION_THRESHOLD = 0.23;
const BTC_ADOPTION_UTILIZATION_K_BONUS = 0.0007;
/** Noise applied to k only when meaningfulBuying; when passive, k stays at base rate to avoid exponential-looking growth. */
const BTC_ADOPTION_NOISE_SCALE = 0.008;
const BTC_ADOPTION_PASSIVE_NOISE_SCALE = 0.0009;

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
    const baseline = getInflationAdjustedBaseline(macro, macro.initialBitcoinPrice, 100_000);
    const priceRatio = baseline > 0 ? currentPrice / baseline : 0;
    const priceAboveBaseline = priceRatio >= BTC_ADOPTION_PRICE_ABOVE_BASELINE_THRESHOLD;

    const { maxGameHoldings, totalHeld } = getBtcSupplyInfo(macro, gameState.companies);
    const utilization = maxGameHoldings > 0 ? Math.min(1, totalHeld / maxGameHoldings) : 0;

    const meaningfulBuying =
        priceAboveBaseline && utilization >= BTC_ADOPTION_UTILIZATION_THRESHOLD;

    let growthMultiplier = 1.0;
    if (meaningfulBuying) {
        if (macro.fiatConfidence < 50) {
            growthMultiplier *= 1.7;
        }
        if (macro.activeEvents && macro.activeEvents.length > 0) {
            growthMultiplier *= 1.4;
        }
        if (
            isFiatOrTransitional(macro.monetaryStandard) && macro.inflationRate > 0.2
        ) {
            growthMultiplier *= 2.6;
        }
    }

    let k = LOGISTIC_BASE_DAILY_K * growthMultiplier;
    if (meaningfulBuying) {
        k += BTC_ADOPTION_UTILIZATION_K_BONUS * (utilization - BTC_ADOPTION_UTILIZATION_THRESHOLD);
    }
    const noiseScale = meaningfulBuying ? BTC_ADOPTION_NOISE_SCALE : BTC_ADOPTION_PASSIVE_NOISE_SCALE;
    const boundedNoise = (Math.random() - 0.5) * 2 * noiseScale;
    k = Math.max(0, k + boundedNoise);

    const A = Math.max(BITCOIN_ADOPTION_FLOOR, macro.bitcoinAdoption);
    macro.bitcoinAdoption = logisticStep(A, k, BTC_ADOPTION_CAP, 1);
}
