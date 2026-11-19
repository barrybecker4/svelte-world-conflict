// Stock bubble/burst and depressed recovery logic

import type { MacroState } from '#lib/game/types.js';
import { getStockRecoveryDailyReturn, getStockBaselineInPriceUnits } from './assetReturns';

const STOCK_MOMENTUM_DAYS = 90;
const BUBBLE_RISK_THRESHOLD = 0.7;
const BUBBLE_AMPLIFY_FACTOR = 1.3;
const BURST_DAILY_PROBABILITY = 0.01;
const BURST_MIN = -0.25;
const BURST_MAX = -0.15;
const POST_BURST_MEAN_REVERSION = -0.02;
const POST_BURST_DAYS = 30;
const STOCK_POST_BURST_DRAG_MIN_RATIO = 0.3;

/**
 * Update stock bubble state: history, bubbleRiskIndex, postBurstRecoveryDays
 */
export function updateStockBubbleState(macro: MacroState, currentPrice: number): void {
    const history = macro.stockIndexHistory ?? [];
    history.push(currentPrice);
    if (history.length > STOCK_MOMENTUM_DAYS) history.shift();
    macro.stockIndexHistory = history;

    if (history.length >= STOCK_MOMENTUM_DAYS) {
        const oldPrice = history[0];
        const momentum = (currentPrice - oldPrice) / oldPrice;
        const sentimentContrib = Math.max(0, (macro.marketSentiment - 0.5) * 2);
        const gdpContrib = Math.max(0, macro.gdpGrowthRate * 10);
        macro.bubbleRiskIndex = Math.min(1, (momentum * 2 + sentimentContrib + gdpContrib) / 3);
    } else {
        macro.bubbleRiskIndex = 0;
    }
    if ((macro.postBurstRecoveryDays ?? 0) > 0) {
        macro.postBurstRecoveryDays = (macro.postBurstRecoveryDays ?? 0) - 1;
    }
}

export interface StockBubbleEffects {
    dailyReturn: number;
    burstMultiplier: number;
}

/**
 * Apply bubble effects: amplify positive returns, post-burst drag, burst probability, recovery return
 */
export function applyStockBubbleEffects(
    dailyReturn: number,
    macro: MacroState,
    currentPrice: number
): StockBubbleEffects {
    let modifiedReturn = dailyReturn;
    let burstMultiplier = 1;

    const baseline = getStockBaselineInPriceUnits(macro);
    const priceRatio = baseline > 0 ? currentPrice / baseline : 0;
    const bubbleRisk = macro.bubbleRiskIndex ?? 0;

    if (bubbleRisk > BUBBLE_RISK_THRESHOLD && dailyReturn > 0) {
        modifiedReturn *= BUBBLE_AMPLIFY_FACTOR;
    }
    if ((macro.postBurstRecoveryDays ?? 0) > 0 && priceRatio > STOCK_POST_BURST_DRAG_MIN_RATIO) {
        modifiedReturn += POST_BURST_MEAN_REVERSION;
    }
    if (bubbleRisk > BUBBLE_RISK_THRESHOLD && Math.random() < BURST_DAILY_PROBABILITY) {
        burstMultiplier = 1 + (BURST_MIN + Math.random() * (BURST_MAX - BURST_MIN));
        macro.bubbleRiskIndex = 0;
        macro.postBurstRecoveryDays = POST_BURST_DAYS;
    }
    modifiedReturn += getStockRecoveryDailyReturn(macro, currentPrice);

    return { dailyReturn: modifiedReturn, burstMultiplier };
}
