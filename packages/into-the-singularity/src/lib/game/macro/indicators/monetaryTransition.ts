import type { MacroState, GameState } from '../../types';
import { updateCreditLine } from '$lib/game/market/loans';

/** True if adoption/confidence would imply Bitcoin standard (used to trigger bitcoin_standard_approaching). */
export function wouldTransitionToBitcoin(macro: MacroState): boolean {
    return (
        macro.bitcoinAdoption >= 60 ||
        (macro.bitcoinAdoption > 50 && macro.fiatConfidence < 50)
    );
}

/**
 * Sets monetary standard from adoption/confidence. When the threshold for Bitcoin standard
 * would be met, we stay in 'transitional' until the bitcoin_standard event fires (six months
 * after bitcoin_standard_approaching); the actual switch to 'bitcoin' is done in
 * triggerBitcoinStandardEvent.
 */
function setStandardFromAdoption(macro: MacroState): void {
    if (macro.monetaryStandard === 'bitcoin') return;
    if (macro.bitcoinAdoption >= 25) {
        macro.monetaryStandard = 'transitional';
        macro.fiatConfidence = 0;
        return;
    }
    if (macro.bitcoinAdoption > 20 && macro.fiatConfidence < 50) {
        macro.monetaryStandard = 'transitional';
        macro.fiatConfidence = 0;
        return;
    }
    if (macro.bitcoinAdoption > 30 || macro.fiatConfidence < 60 || macro.inflationRate >= 0.2) {
        macro.monetaryStandard = 'transitional';
        return;
    }
    macro.monetaryStandard = 'fiat';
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
