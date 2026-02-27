import type { MacroState, GameState } from '../../types';
import { updateCreditLine } from '$lib/game/market/loans';

function setStandardFromAdoption(macro: MacroState): void {
    if (macro.bitcoinAdoption >= 99) {
        macro.monetaryStandard = 'bitcoin';
        macro.fiatConfidence = 0;
        return;
    }
    if (macro.bitcoinAdoption > 60 && macro.fiatConfidence < 40) {
        macro.monetaryStandard = 'bitcoin';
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
