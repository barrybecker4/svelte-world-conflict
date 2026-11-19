import type { MacroState } from '#lib/game/types.js';
import { deserializeDate } from '#lib/game/utils/serializationUtils.js';
import { calculateAIWorkforcePercentage } from '#lib/game/macro/macroIndicators.js';
import type { AggregatedDataPoint } from './history/shared';

/**
 * Single chart point from live macro when macroHistory is empty (game start / before first snapshot).
 * Keeps Markets, World, and other chart UIs aligned on the same indicator values.
 */
export function buildSyntheticMacroHistoryPoint(macro: MacroState, currentDate: Date | string): AggregatedDataPoint {
    const date = deserializeDate(currentDate);
    const ap = macro.assetPrices;
    return {
        date,
        indicators: {
            gdpGrowthRate: macro.gdpGrowthRate,
            globalGdp: macro.globalGdp ?? 100_000_000_000_000,
            inflationRate: macro.inflationRate,
            unemploymentRate: macro.unemploymentRate,
            interestRate: macro.interestRate,
            debtToGdp: macro.debtToGdp,
            marketSentiment: macro.marketSentiment,
            bitcoinAdoption: macro.bitcoinAdoption,
            fiatConfidence: macro.fiatConfidence,
            btcDeflationRate: macro.btcDeflationRate,
            aiWorkforcePercentage: calculateAIWorkforcePercentage(macro),
            aiProductivityGain: macro.aiProductivityGain,
            assetPrices: {
                stockIndex: ap?.stockIndex ?? 0,
                bondIndex: ap?.bondIndex ?? 0,
                gold: ap?.gold ?? 0,
                bitcoin: ap?.bitcoin ?? 0,
                realEstate: ap?.realEstate ?? 0
            },
            companySharePrices: {}
        },
        label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    };
}

export function buildSyntheticMacroHistorySeries(macro: MacroState, currentDate: Date | string): AggregatedDataPoint[] {
    return [buildSyntheticMacroHistoryPoint(macro, currentDate)];
}
