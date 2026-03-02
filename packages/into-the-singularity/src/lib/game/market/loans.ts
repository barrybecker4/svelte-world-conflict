// Loan and credit calculations under different monetary standards

import type { Company, MacroState } from '$lib/game/types';

export interface LoanAnalysis {
    nominalRate: number;
    realCost: number;
    attractive: boolean;
    explanation: string;
}

export interface WageOutcome {
    newWage: number;
    difficulty: 'easy' | 'normal' | 'hard';
    attritionRisk?: 'low' | 'medium' | 'high';
}

/**
 * Calculate loan cost analysis
 */
export function calculateLoanCost(loanAmount: number, nominalInterestRate: number, macro: MacroState): LoanAnalysis {
    if (macro.monetaryStandard === 'fiat') {
        const realCost = nominalInterestRate - macro.inflationRate;
        return {
            nominalRate: nominalInterestRate,
            realCost: realCost,
            attractive: realCost < 0.05,
            explanation: `Real cost: ${(realCost * 100).toFixed(1)}% (nominal ${(nominalInterestRate * 100).toFixed(1)}% - inflation ${(macro.inflationRate * 100).toFixed(1)}%)`
        };
    }
    const realCost = nominalInterestRate + macro.btcDeflationRate;
    return {
        nominalRate: nominalInterestRate,
        realCost: realCost,
        attractive: false,
        explanation: `Real cost: ${(realCost * 100).toFixed(1)}% (nominal ${(nominalInterestRate * 100).toFixed(1)}% + BTC appreciation ${(macro.btcDeflationRate * 100).toFixed(1)}%)`
    };
}

/**
 * Calculate credit availability for a company.
 * Under Bitcoin standard returns BTC (company.cash and valuation are in BTC for comparison).
 */
export function calculateCreditAvailability(company: Company, macro: MacroState): number {
    if (macro.monetaryStandard === 'fiat') {
        const valuationAtStartOfYear = company.valuationAtStartOfYear || company.valuation;
        return valuationAtStartOfYear / 2;
    }
    const valuationAtStartOfYear = company.valuationAtStartOfYear || company.valuation;
    if (valuationAtStartOfYear <= 0) return 0;
    const btcPrice = macro.assetPrices?.bitcoin ?? 1;
    const valuationInBtc = btcPrice > 0 ? valuationAtStartOfYear / btcPrice : 0;
    if (valuationInBtc <= 0) return 0;
    const collateralValue = company.cash;
    const collateralRatio = collateralValue / valuationInBtc;
    const baseCreditLine = valuationInBtc / 2;
    return baseCreditLine * 0.1 * Math.min(1, collateralRatio * 2);
}

/**
 * Calculate wage negotiation outcome
 */
export function calculateWageNegotiation(currentWage: number, macro: MacroState): WageOutcome {
    if (macro.monetaryStandard === 'fiat') {
        const expectedRaise = macro.inflationRate + 0.02;
        return {
            newWage: currentWage * (1 + expectedRaise),
            difficulty: 'normal'
        };
    }
    const expectedCut = macro.btcDeflationRate * 0.8;
    const resistance = 0.3;
    const actualCut = expectedCut * (1 - resistance * 0.5);
    return {
        newWage: currentWage * (1 - actualCut),
        difficulty: 'normal',
        attritionRisk: 'low'
    };
}

/**
 * Update company credit line based on monetary standard
 */
export function updateCreditLine(company: Company, macro: MacroState): void {
    const newCreditLine = calculateCreditAvailability(company, macro);
    company.creditLine = newCreditLine;

    // If credit used exceeds new limit, force repayment
    if (company.creditUsed > company.creditLine) {
        const excess = company.creditUsed - company.creditLine;
        company.totalDebt = Math.max(0, company.totalDebt - excess);
        company.creditUsed = company.creditLine;
    }
}
