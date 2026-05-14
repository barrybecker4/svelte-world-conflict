import type { MacroState } from '$lib/game/types';

function applyInflationFactor(currentCumulativeInflation: number, annualRate: number): number {
    const dailyFactor = 1 + annualRate / 365;
    return (1 + currentCumulativeInflation) * dailyFactor - 1;
}

function applyDeflationFactor(currentCumulativeInflation: number, annualRate: number): number {
    const dailyFactor = 1 - annualRate / 365;
    return (1 + currentCumulativeInflation) * dailyFactor - 1;
}

function hybridCumulativeInflationDampener(macro: MacroState): number {
    if (macro.btcGradualRegime !== 'hybrid_permanent' || macro.monetaryStandard !== 'transitional') return 1;
    return 0.87;
}

export function applyCumulativeInflationDaily(macro: MacroState): void {
    const standard = macro.monetaryStandard;
    if (standard === 'fiat' || standard === 'transitional') {
        const rate = macro.inflationRate * hybridCumulativeInflationDampener(macro);
        macro.cumulativeInflation = applyInflationFactor(macro.cumulativeInflation, rate);
        return;
    }

    if (standard !== 'bitcoin') return;

    macro.yearsOnBtcStandard += 1 / 365;
    macro.cumulativeInflation = applyDeflationFactor(macro.cumulativeInflation, macro.btcDeflationRate ?? 0);
}
