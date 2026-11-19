export type { AiDifficulty as AIDifficulty } from '#lib/game/types.js';
export type { AIDecisionContext } from './shared/context';
export {
    calculateCashRatio,
    decideAiPayrollPercent,
    decideEngineeringPercent,
    decideManufacturingPercent,
    decideMarketingPercent,
    decideRDPercent,
    getAiPayrollTargetPercent,
    getDifficultyMultiplier
} from './budget/percentages';
export { AI_BITCOIN_STANDARD_CONVERSION_TAG, decideInvestments } from './budget/investments';
export { decideLoanRepayment, decideLoanRequest, decideStockBuyback } from './budget/financing';
