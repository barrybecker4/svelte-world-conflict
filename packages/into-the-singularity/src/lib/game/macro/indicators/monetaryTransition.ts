import type { MacroState, GameState } from '../../types';
import { updateCreditLine } from '#lib/game/market/loans.js';

/** True if adoption/confidence would imply Bitcoin standard (used to start the transition clock). */
export function wouldTransitionToBitcoin(macro: MacroState): boolean {
    return macro.bitcoinAdoption >= 75 || (macro.bitcoinAdoption > 55 && macro.fiatConfidence < 50);
}

function shouldResetFiatConfidence(macro: MacroState): boolean {
    if (macro.bitcoinAdoption >= 25) return true;
    return macro.bitcoinAdoption > 20 && macro.fiatConfidence < 50;
}

const TRANSITIONAL_FIAT_CONFIDENCE_CAP = 35;

function shouldUseTransitionalStandard(macro: MacroState): boolean {
    if (shouldResetFiatConfidence(macro)) return true;
    if (macro.fiatConfidence < 60) return true;
    return macro.inflationRate >= 0.2;
}

function setStandardFromAdoption(macro: MacroState): void {
    if (macro.monetaryStandard === 'bitcoin') return;
    if (!shouldUseTransitionalStandard(macro)) {
        macro.monetaryStandard = 'fiat';
        return;
    }
    if (shouldResetFiatConfidence(macro)) {
        // Avoid forced fiat-confidence collapse; we need room for both gradual and crisis BTC paths.
        macro.fiatConfidence = Math.min(macro.fiatConfidence, TRANSITIONAL_FIAT_CONFIDENCE_CAP);
    }
    macro.monetaryStandard = 'transitional';
}

function resetYearsOnBitcoinIfTransition(macro: MacroState, oldStandard: string): void {
    if (oldStandard === 'bitcoin') return;
    if (macro.monetaryStandard !== 'bitcoin') return;
    macro.yearsOnBtcStandard = 0;
}

function updateCreditLinesForCompanies(gameState: GameState, macro: MacroState): void {
    const companies = gameState.companies.values();
    for (const company of companies) {
        if (company.status !== 'active') continue;
        updateCreditLine(company, macro);
    }
}

export function checkMonetaryStandardTransition(macro: MacroState, gameState: GameState): void {
    const oldStandard = macro.monetaryStandard;
    setStandardFromAdoption(macro);
    resetYearsOnBitcoinIfTransition(macro, oldStandard);
    if (oldStandard === macro.monetaryStandard) return;
    updateCreditLinesForCompanies(gameState, macro);
}
