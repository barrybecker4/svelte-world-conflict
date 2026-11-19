import type { Company, InvestmentOrder } from '#lib/game/types.js';

export function markCompletedAiStrategies(company: Company, order: InvestmentOrder): void {
    if (order.strategyTag !== 'ai_bitcoin_standard_conversion') return;
    company.aiState = {
        ...company.aiState,
        bitcoinStandardConversionCompleted: true
    };
}
