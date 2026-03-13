import type { MacroState } from '../../types';
import { calculateAIWorkforcePercentage } from './caps';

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

function applyFiatInflation(macro: MacroState): void {
    const baseInflation = 0.03;
    const growthAdjustment = macro.gdpGrowthRate * 0.2;
    const wagePressureComponent = computeWagePressureComponent(macro);
    const randomChange = (Math.random() - 0.5) * 0.01;
    const confidence = macro.fiatConfidence;
    const fiatConfidenceImpact = confidence < 50 ? (50 - Math.max(0, confidence)) * 0.001 : 0;
    let raw = baseInflation + growthAdjustment + wagePressureComponent + fiatConfidenceImpact + randomChange;
    raw = applyMeanReversion(macro, raw);
    macro.inflationRate = Math.max(0.02, Math.min(0.08, raw));
}

function hasHighInflationEventActive(macro: MacroState): boolean {
    const ids = new Set(macro.activeEvents?.map(e => e.id) ?? []);
    return ids.has('inflation_spike') || ids.has('hyperinflation');
}

const MEAN_REVERSION_COEFFICIENT = -0.06;

function applyMeanReversion(macro: MacroState, raw: number): number {
    const current = macro.inflationRate ?? 0;
    if (current <= 0.1 || hasHighInflationEventActive(macro)) return raw;
    const meanReversion = (current - 0.05) * MEAN_REVERSION_COEFFICIENT;
    return raw + meanReversion;
}

function applyTransitionalInflation(macro: MacroState): void {
    const baseInflation = 0.03;
    const growthAdjustment = macro.gdpGrowthRate * 0.2;
    const wagePressureComponent = computeWagePressureComponent(macro);
    const randomChange = (Math.random() - 0.5) * 0.01;
    const confidence = Math.max(0, macro.fiatConfidence);
    const runawayImpact = (100 - confidence) * 0.004;
    let raw = baseInflation + growthAdjustment + wagePressureComponent + runawayImpact + randomChange;
    raw = applyMeanReversion(macro, raw);
    macro.inflationRate = Math.max(0.02, Math.min(1.5, raw));
    macro.btcDeflationRate = 0;
}

export function updateInflation(macro: MacroState): void {
    const standard = macro.monetaryStandard;
    if (standard === 'bitcoin') {
        applyBitcoinDeflation(macro);
        return;
    }
    if (standard === 'fiat') {
        applyFiatInflation(macro);
        return;
    }
    applyTransitionalInflation(macro);
}
