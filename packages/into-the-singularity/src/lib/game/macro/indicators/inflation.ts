import type { GameState, MacroState } from '../../types';
import { adjustmentStep } from '../dynamics/odeHelpers';
import { calculateAIWorkforcePercentage } from './caps';

/** Speed of adjustment toward target inflation per month (d pi/dt = lambda * (pi* - pi)) */
const INFLATION_ADJUSTMENT_LAMBDA = 0.15;

function applyBitcoinDeflation(macro: MacroState): void {
    const g = Math.max(-0.999, macro.gdpGrowthRate);
    macro.btcDeflationRate = g / (1 + g);
    macro.inflationRate = -macro.btcDeflationRate;
}

function computeWagePressureComponent(macro: MacroState): number {
    const baseWagePressure = Math.max(0, (0.04 - macro.unemploymentRate) * 0.5);
    const humanWorkforcePercentage = 1 - calculateAIWorkforcePercentage(macro);
    const wagePressure = baseWagePressure * humanWorkforcePercentage;
    return wagePressure * 0.3;
}

function computeFiatPiTarget(macro: MacroState, inflationVolatilityMultiplier: number): number {
    const baseInflation = 0.03;
    const growthAdjustment = macro.gdpGrowthRate * 0.2;
    const wagePressureComponent = computeWagePressureComponent(macro);
    const randomChange = (Math.random() - 0.5) * 0.01 * inflationVolatilityMultiplier;
    const confidence = macro.fiatConfidence;
    const fiatConfidenceImpact = confidence < 50 ? (50 - Math.max(0, confidence)) * 0.001 : 0;
    return baseInflation + growthAdjustment + wagePressureComponent + fiatConfidenceImpact + randomChange;
}

function applyFiatInflation(macro: MacroState, inflationVolatilityMultiplier: number): void {
    const piTarget = computeFiatPiTarget(macro, inflationVolatilityMultiplier);
    const current = macro.inflationRate ?? 0.03;
    if (hasHighInflationEventActive(macro)) {
        macro.inflationRate = Math.max(0.02, Math.min(0.08, current));
        return;
    }
    if (current > 0.1) {
        macro.inflationRate = Math.max(0.02, Math.min(0.08, piTarget));
        return;
    }
    const next = adjustmentStep(current, piTarget, INFLATION_ADJUSTMENT_LAMBDA, 1);
    macro.inflationRate = Math.max(0.02, Math.min(0.08, next));
}

function hasHighInflationEventActive(macro: MacroState): boolean {
    const ids = new Set(macro.activeEvents?.map(e => e.id) ?? []);
    return ids.has('inflation_spike') || ids.has('hyperinflation');
}

function computeTransitionalPiTarget(macro: MacroState, inflationVolatilityMultiplier: number): number {
    const baseInflation = 0.03;
    const growthAdjustment = macro.gdpGrowthRate * 0.2;
    const wagePressureComponent = computeWagePressureComponent(macro);
    const randomChange = (Math.random() - 0.5) * 0.01 * inflationVolatilityMultiplier;
    const confidence = Math.max(0, macro.fiatConfidence);
    const runawayImpact = (100 - confidence) * 0.004;
    return baseInflation + growthAdjustment + wagePressureComponent + runawayImpact + randomChange;
}

function applyTransitionalInflation(macro: MacroState, inflationVolatilityMultiplier: number): void {
    const piTarget = computeTransitionalPiTarget(macro, inflationVolatilityMultiplier);
    const current = macro.inflationRate ?? 0.03;
    if (hasHighInflationEventActive(macro)) {
        macro.inflationRate = Math.max(0.02, Math.min(1.5, current));
        macro.btcDeflationRate = 0;
        return;
    }
    if (current > 0.1) {
        macro.inflationRate = Math.max(0.02, Math.min(1.5, piTarget));
        macro.btcDeflationRate = 0;
        return;
    }
    const next = adjustmentStep(current, piTarget, INFLATION_ADJUSTMENT_LAMBDA, 1);
    macro.inflationRate = Math.max(0.02, Math.min(1.5, next));
    macro.btcDeflationRate = 0;
}

export function updateInflation(macro: MacroState, gameState: GameState): void {
    const standard = macro.monetaryStandard;
    if (standard === 'bitcoin') {
        applyBitcoinDeflation(macro);
        return;
    }
    const vol = gameState.config.inflationVolatilityMultiplier;
    if (standard === 'fiat') {
        applyFiatInflation(macro, vol);
        return;
    }
    applyTransitionalInflation(macro, vol);
}
