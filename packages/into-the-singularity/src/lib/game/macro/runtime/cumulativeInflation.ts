import type { MacroState } from '$lib/game/types';

function applyInflationFactor(
    currentCumulativeInflation: number,
    annualRate: number
): number {
    const dailyFactor = 1 + annualRate / 365;
    return (1 + currentCumulativeInflation) * dailyFactor - 1;
}

function applyDeflationFactor(
    currentCumulativeInflation: number,
    annualRate: number
): number {
    const dailyFactor = 1 - annualRate / 365;
    return (1 + currentCumulativeInflation) * dailyFactor - 1;
}

export function applyCumulativeInflationDaily(macro: MacroState): void {
    const standard = macro.monetaryStandard;
    if (standard === 'fiat' || standard === 'transitional') {
        macro.cumulativeInflation = applyInflationFactor(
            macro.cumulativeInflation,
            macro.inflationRate
        );
        return;
    }

    if (standard !== 'bitcoin') return;

    macro.yearsOnBtcStandard += 1 / 365;
    macro.cumulativeInflation = applyDeflationFactor(
        macro.cumulativeInflation,
        macro.btcDeflationRate ?? 0
    );
}
