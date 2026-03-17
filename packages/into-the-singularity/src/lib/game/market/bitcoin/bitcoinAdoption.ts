// Bitcoin adoption and circulating supply decay

import type { MacroState, GameState } from '$lib/game/types';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '$lib/game/constants/gameConstants';
import { logisticStep } from '$lib/game/macro/dynamics/odeHelpers';
import { isFiatOrTransitional } from '../monetaryStandard';
import { getBtcSupplyInfo } from './bitcoinTrading';

/** Annual decay rate for BTC circulating supply (lost keys, etc.) */
const BTC_SUPPLY_DECAY_RATE = 0.005; // 0.5% per year

/** Base monthly adoption rate; converted to daily k for logistic S-curve */
const MONTHLY_BASE_ADOPTION_RATE = 0.012;

/** Daily growth rate for logistic dA/dt = k*A*(1-A/100); tuned so low-A growth matches prior linear step */
const LOGISTIC_BASE_DAILY_K = 0.00071;
const BTC_ADOPTION_CAP = 100;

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
const BTC_ADOPTION_NOISE_SCALE = 0.008;

/**
 * Update Bitcoin adoption via logistic S-curve: dA/dt = k*A*(1-A/100).
 * k is driven by fiat confidence, events, inflation, and corporate utilization.
 * Under Bitcoin standard adoption is 100 and not updated.
 */
export function updateBitcoinAdoption(macro: MacroState, gameState: GameState): void {
    if (macro.monetaryStandard === 'bitcoin') {
        macro.bitcoinAdoption = BTC_ADOPTION_CAP;
        return;
    }

    const { maxGameHoldings, totalHeld } = getBtcSupplyInfo(macro, gameState.companies);
    const utilization = maxGameHoldings > 0 ? Math.min(1, totalHeld / maxGameHoldings) : 0;

    let growthMultiplier = 1.0;
    if (macro.fiatConfidence < 50) {
        growthMultiplier *= 1.8;
    }
    if (macro.activeEvents && macro.activeEvents.length > 0) {
        growthMultiplier *= 1.4;
    }
    if (
        isFiatOrTransitional(macro.monetaryStandard) && macro.inflationRate > 0.2
    ) {
        growthMultiplier *= 2.7;
    }

    let k = LOGISTIC_BASE_DAILY_K * growthMultiplier;
    if (utilization > BTC_ADOPTION_UTILIZATION_THRESHOLD) {
        k += BTC_ADOPTION_UTILIZATION_K_BONUS * (utilization - BTC_ADOPTION_UTILIZATION_THRESHOLD);
    }
    const boundedNoise = (Math.random() - 0.5) * 2 * BTC_ADOPTION_NOISE_SCALE;
    k = Math.max(0, k + boundedNoise);

    const A = macro.bitcoinAdoption;
    macro.bitcoinAdoption = logisticStep(A, k, BTC_ADOPTION_CAP, 1);
}
