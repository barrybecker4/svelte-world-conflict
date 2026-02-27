import type { MacroState } from '../../types';

const DEBT_TO_GDP_MIN = 0.3;
const DEBT_TO_GDP_MAX = 3.0;
const ANNUAL_DRIFT = 0.007; // ~0.7% per year upward
const QUARTERLY_RANDOM_RANGE = 0.003; // ±0.3% fluctuation per quarter

export function updateDebtToGdp(macro: MacroState): void {
    if (macro.monetaryStandard === 'bitcoin') return;
    const drift = ANNUAL_DRIFT / 4;
    const fluctuation = (Math.random() - 0.5) * 2 * QUARTERLY_RANDOM_RANGE;
    const delta = drift + fluctuation;
    macro.debtToGdp = Math.max(DEBT_TO_GDP_MIN, Math.min(DEBT_TO_GDP_MAX, macro.debtToGdp + delta));
}
