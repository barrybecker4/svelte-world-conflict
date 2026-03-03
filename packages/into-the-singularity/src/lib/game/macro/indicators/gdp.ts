import type { MacroState } from '../../types';
import { calculateTechBias, calculateWealthChangeRate, calculateEffectiveQuarterlyGrowthFactor } from '../macroIndicatorsCalculations';
import { getMaxGdpGrowthCap, calculateAIWorkforcePercentage } from './caps';
import { calculateAggregateWealth } from './wealth';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    GDP_VELOCITY_AT_BTC_TRANSITION,
    GDP_VELOCITY_MAX_EXTRA_FROM_AI
} from '../../constants/bitcoinConstants';

const BASE_GROWTH = 0.025;
const NEUTRAL_RATE = 0.03;
const QUARTERLY_FACTOR = 0.25;

/** Under Bitcoin standard: velocity of money growth per quarter (~2% per year). */
const VELOCITY_GROWTH_PER_QUARTER = 0.005;
/** Under Bitcoin standard: velocity cap (multiplier). */
const VELOCITY_CEILING = 1.5;

/**
 * Effective velocity for GDP-in-BTC cap. Varies with AI workforce share via sqrt (diminishing returns).
 * Prevents velocity from scaling linearly with unbounded AI growth. GDP cap = allocableSupply * this.
 */
function computeEffectiveVelocityForGdpCap(macro: MacroState): number {
    const aiShare = calculateAIWorkforcePercentage(macro);
    const extraFromAi = GDP_VELOCITY_MAX_EXTRA_FROM_AI * Math.sqrt(aiShare);
    return GDP_VELOCITY_AT_BTC_TRANSITION + extraFromAi;
}

function computeGrowthComponents(macro: MacroState): {
    baseGrowth: number;
    maxCap: number;
    minFloor: number;
    techBias: number;
    unemploymentPenalty: number;
    rateImpact: number;
    wealthEffect: number;
} {
    const techBiasResult = calculateTechBias(macro);
    const maxGrowthCap = getMaxGdpGrowthCap(macro);
    const humanWorkforcePercentage = 1 - calculateAIWorkforcePercentage(macro);
    const unemploymentPenalty = macro.unemploymentRate * -0.05 * humanWorkforcePercentage;
    const rateImpact = -(macro.effectiveInterestRate - NEUTRAL_RATE) * 0.5;
    const currentWealth = calculateAggregateWealth(macro);
    macro.wealthChangeRate = calculateWealthChangeRate(currentWealth, macro.previousAggregateWealth);
    macro.previousAggregateWealth = currentWealth;
    macro.aggregateWealth = currentWealth;
    const wealthEffect = macro.wealthChangeRate * 0.03;
    return {
        baseGrowth: BASE_GROWTH,
        maxCap: maxGrowthCap,
        minFloor: techBiasResult.minGrowthFloor,
        techBias: techBiasResult.techBias,
        unemploymentPenalty,
        rateImpact,
        wealthEffect
    };
}

export function updateGDPGrowth(macro: MacroState): void {
    const aiBoost = macro.aiProductivityGain * 0.45;
    const components = computeGrowthComponents(macro);
    const rawGrowth =
        components.baseGrowth +
        aiBoost +
        components.techBias +
        components.unemploymentPenalty +
        components.rateImpact +
        components.wealthEffect;
    macro.gdpGrowthRate = Math.max(
        components.minFloor,
        Math.min(components.maxCap, rawGrowth)
    );
    const growthFactor = calculateEffectiveQuarterlyGrowthFactor(macro);
    const effectiveQuarterlyGrowth = macro.gdpGrowthRate * QUARTERLY_FACTOR * growthFactor;
    const currentGdp = macro.globalGdp || 100_000_000_000_000;
    macro.globalGdp = currentGdp * (1 + effectiveQuarterlyGrowth);

    if (macro.monetaryStandard === 'bitcoin' && macro.globalGdpBtc != null) {
        const realQuarterly = effectiveQuarterlyGrowth;
        const deflationQuarterly = (macro.btcDeflationRate ?? 0) * QUARTERLY_FACTOR;
        let vel = macro.velocityOfMoney ?? 1.0;
        vel = Math.min(VELOCITY_CEILING, vel * (1 + VELOCITY_GROWTH_PER_QUARTER));
        macro.velocityOfMoney = vel;
        const velocityUplift = (vel - 1) * 0.01;
        macro.globalGdpBtc =
            macro.globalGdpBtc *
            (1 + realQuarterly) *
            (1 - deflationQuarterly) *
            (1 + velocityUplift);
        if (macro.globalGdpBtc <= 0) macro.globalGdpBtc = 1e-9;

        const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
        const allocableSupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const effectiveVelocity = computeEffectiveVelocityForGdpCap(macro);
        const maxGdpBtc = allocableSupply * effectiveVelocity;
        macro.globalGdpBtc = Math.min(macro.globalGdpBtc, maxGdpBtc);
    }
}
