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
    const raw = baseInflation + growthAdjustment + wagePressureComponent + fiatConfidenceImpact + randomChange;
    macro.inflationRate = Math.max(0.02, Math.min(0.08, raw));
}

function applyTransitionalInflation(macro: MacroState): void {
    const baseInflation = 0.03;
    const growthAdjustment = macro.gdpGrowthRate * 0.2;
    const wagePressureComponent = computeWagePressureComponent(macro);
    const randomChange = (Math.random() - 0.5) * 0.01;
    const confidence = Math.max(0, macro.fiatConfidence);
    const runawayImpact = (100 - confidence) * 0.004;
    const raw = baseInflation + growthAdjustment + wagePressureComponent + runawayImpact + randomChange;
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
