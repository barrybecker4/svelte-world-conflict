import type { MacroState, GameState } from '../../types';
import { sumFiatConfidenceFromEvents } from '../macroIndicatorsCalculations';

function getInverseCorrelation(bitcoinAdoption: number): number {
    if (bitcoinAdoption <= 50) return 100 - bitcoinAdoption * 0.4;
    return 80 - (bitcoinAdoption - 50) * 1.6;
}

function getInflationImpact(macro: MacroState): number {
    const standard = macro.monetaryStandard;
    if (standard === 'fiat' || standard === 'transitional') {
        return (macro.inflationRate - 0.03) * -100;
    }
    return 0;
}

function getStabilityPenalty(macro: MacroState): number {
    const raw = macro.politicalStability;
    if (typeof raw !== 'number') return 0;
    const normalized = raw > 1 ? raw / 100 : raw;
    return (1 - normalized) * 20;
}

function applyFiatTransitionalAdjustments(macro: MacroState, base: number): number {
    let result = base;
    if (macro.unemploymentRate > 0.05) {
        result -= (macro.unemploymentRate - 0.05) * 50;
    }
    const fear = typeof macro.fearIndex === 'number' ? macro.fearIndex : 0;
    result -= fear * 0.1;
    result -= getStabilityPenalty(macro);
    return result;
}

export function updateFiatConfidence(macro: MacroState, gameState?: GameState): void {
    if (macro.monetaryStandard === 'bitcoin') {
        macro.fiatConfidence = 0;
        return;
    }
    const inverseCorrelation = getInverseCorrelation(macro.bitcoinAdoption);
    const randomFluctuation = (Math.random() - 0.5) * 10;
    const inflationImpact = getInflationImpact(macro);
    let baseFiatConfidence = inverseCorrelation + randomFluctuation + inflationImpact;
    const standard = macro.monetaryStandard;
    if (standard === 'fiat' || standard === 'transitional') {
        baseFiatConfidence = applyFiatTransitionalAdjustments(macro, baseFiatConfidence);
    }
    if (gameState) {
        const events = macro.activeEvents;
        const currentDate = gameState.currentDate;
        baseFiatConfidence += sumFiatConfidenceFromEvents(events, currentDate);
    }
    macro.fiatConfidence = Math.max(0, Math.min(100, baseFiatConfidence));
}
