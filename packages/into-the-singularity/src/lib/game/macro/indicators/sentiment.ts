import type { MacroState } from '../../types';
import { adjustmentStep } from '../dynamics/odeHelpers';
import { calculateFundamentalSentiment } from '../macroIndicatorsCalculations';

/** Speed of adjustment toward fundamental sentiment per day (dS/dt = lambda * (S* - S)). Lower = slower climb so early years are not a straight line to the cap. */
const SENTIMENT_ADJUSTMENT_LAMBDA = 0.072;
const SENTIMENT_NOISE_SCALE = 0.03;

export function updateMarketSentiment(macro: MacroState): void {
    const rawFundamental = calculateFundamentalSentiment(macro);
    const fundamentalSentiment = Math.max(0, Math.min(1, rawFundamental));
    const boundedNoise = (Math.random() - 0.5) * 2 * SENTIMENT_NOISE_SCALE;
    const next = adjustmentStep(macro.marketSentiment, fundamentalSentiment, SENTIMENT_ADJUSTMENT_LAMBDA, 1);
    macro.marketSentiment = Math.max(0, Math.min(1, next + boundedNoise));
}
