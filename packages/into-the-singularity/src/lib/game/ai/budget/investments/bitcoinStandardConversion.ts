import type { InvestmentOrder } from '#lib/game/types.js';
import { BTC_TRANSITION_CLOCK_STARTER_IDS } from '#lib/game/macro/bitcoinTransitionPath.js';
import { addDays } from '#lib/game/utils/dateUtils.js';
import { getBitcoinStandardTriggerDate } from '#lib/game/utils/bitcoinStandardSchedule.js';
import type { AIDecisionContext } from '../../shared/context';

const MIN_CASH_FOR_BITCOIN_STANDARD_CONVERSION = 1000;
const BITCOIN_STANDARD_CONVERSION_FRACTION = 0.7;
export const AI_BITCOIN_STANDARD_CONVERSION_TAG = 'ai_bitcoin_standard_conversion';

function simpleHash(value: string): number {
    let hash = 0;
    for (let index = 0; index < value.length; index += 1) {
        hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0;
    }
    return Math.abs(hash);
}

function createConversionBuyOrder(amount: number): InvestmentOrder {
    return {
        asset: 'bitcoin',
        type: 'market',
        side: 'buy',
        amount,
        strategyTag: AI_BITCOIN_STANDARD_CONVERSION_TAG
    };
}

function hasBitcoinStandardConversionCompleted(company: AIDecisionContext['company']): boolean {
    return company.aiState?.bitcoinStandardConversionCompleted === true;
}

export function buildBitcoinStandardConversionOrder(context: AIDecisionContext): InvestmentOrder | null {
    const { company, macro, currentDate } = context;
    const occurred = macro.occurredEventIds ?? [];
    if (!BTC_TRANSITION_CLOCK_STARTER_IDS.some(id => occurred.includes(id))) return null;
    if (macro.monetaryStandard === 'bitcoin') return null;
    if ((macro.assetPrices.bitcoin ?? 0) <= 0) return null;
    if (company.cash < MIN_CASH_FOR_BITCOIN_STANDARD_CONVERSION) return null;
    if (currentDate == null) return null;
    if (hasBitcoinStandardConversionCompleted(company)) return null;

    const triggerDate = getBitcoinStandardTriggerDate(macro);
    if (triggerDate == null) return null;

    const approachDate = addDays(triggerDate, -26 * 7);
    const weekIndex = simpleHash(company.id) % 26;
    const companyConversionDate = addDays(approachDate, weekIndex * 7);
    if (currentDate < companyConversionDate) return null;

    const conversionAmount = company.cash * BITCOIN_STANDARD_CONVERSION_FRACTION;
    if (conversionAmount <= MIN_CASH_FOR_BITCOIN_STANDARD_CONVERSION) return null;
    return createConversionBuyOrder(conversionAmount);
}
