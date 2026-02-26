import type { MacroState } from '../../types';
import { calculateFundamentalSentiment } from '../macroIndicatorsCalculations';

const MOMENTUM_WEIGHT = 0.65;
const FUNDAMENTAL_WEIGHT = 0.3;
const MEAN_REVERSION_WEIGHT = 0.05;
const NEUTRAL_SENTIMENT = 0.5;

export function updateMarketSentiment(macro: MacroState): void {
    const fundamentalSentiment = calculateFundamentalSentiment(macro);
    const distanceFromNeutral = Math.abs(macro.marketSentiment - NEUTRAL_SENTIMENT);
    const meanReversionForce = (NEUTRAL_SENTIMENT - macro.marketSentiment) * distanceFromNeutral * 2;
    const randomChange = (Math.random() - 0.5) * 0.06;
    const newSentiment =
        macro.marketSentiment * MOMENTUM_WEIGHT +
        fundamentalSentiment * FUNDAMENTAL_WEIGHT +
        meanReversionForce * MEAN_REVERSION_WEIGHT +
        randomChange;
    macro.marketSentiment = Math.max(0, Math.min(1, newSentiment));
}
