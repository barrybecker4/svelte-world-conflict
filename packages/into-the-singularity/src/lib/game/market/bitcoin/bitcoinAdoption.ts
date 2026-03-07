// Bitcoin adoption and circulating supply decay

import type { MacroState, GameState } from '$lib/game/types';
import { BTC_AVAILABLE_SUPPLY, EXTERNAL_BTC_HOLDING_FRACTION } from '$lib/game/constants/gameConstants';
import { isFiatOrTransitional } from '../monetaryStandard';
import { getBtcSupplyInfo } from './bitcoinTrading';

/** Annual decay rate for BTC circulating supply (lost keys, etc.) */
const BTC_SUPPLY_DECAY_RATE = 0.005; // 0.5% per year

/** use 0.1 or higher during testing, but probably 0.001 is more realistic */
const MONTHLY_BASE_ADOPTION_RATE = 0.03

/**
 * Decay circulating BTC supply to model lost coins.
 * Call annually from macroEconomy.
 */
export function decayBtcCirculatingSupply(macro: MacroState): void {
    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    macro.btcCirculatingSupply = Math.max(10_000_000, supply * (1 - BTC_SUPPLY_DECAY_RATE));
}

const BTC_ADOPTION_UTILIZATION_THRESHOLD = 0.25;
const BTC_ADOPTION_UTILIZATION_DAILY_K = 0.02;

/**
 * Update Bitcoin adoption.
 * Slowly increases with a slight upward bias; minor random daily variation.
 * Tied to game actions: corporate BTC holdings (utilization) boost adoption.
 */
export function updateBitcoinAdoption(macro: MacroState, gameState: GameState): void {
    const { maxGameHoldings, totalHeld } = getBtcSupplyInfo(macro, gameState.companies);
    const utilization = maxGameHoldings > 0 ? Math.min(1, totalHeld / maxGameHoldings) : 0;

    const baseMonthlyGrowth = MONTHLY_BASE_ADOPTION_RATE / 30;
    let growthMultiplier = 1.0;
    if (macro.fiatConfidence < 50) {
        growthMultiplier *= 2;
    }
    if (macro.activeEvents && macro.activeEvents.length > 0) {
        growthMultiplier *= 1.5;
    }
    if (
        isFiatOrTransitional(macro.monetaryStandard) && macro.inflationRate > 0.2
    ) {
        growthMultiplier *= 3;
    }

    let dailyGrowth = baseMonthlyGrowth * growthMultiplier;
    if (utilization > BTC_ADOPTION_UTILIZATION_THRESHOLD) {
        dailyGrowth += BTC_ADOPTION_UTILIZATION_DAILY_K * (utilization - BTC_ADOPTION_UTILIZATION_THRESHOLD);
    }

    const randomDelta = (Math.random() - 0.4) * 0.015;
    macro.bitcoinAdoption = Math.max(0, Math.min(100, macro.bitcoinAdoption + dailyGrowth + randomDelta));
}
