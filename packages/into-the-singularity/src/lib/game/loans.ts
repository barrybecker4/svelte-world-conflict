// Loan and credit calculations under different monetary standards

import type { Company, MacroState } from './types';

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
export function calculateLoanCost(
    loanAmount: number,
    nominalInterestRate: number,
    macro: MacroState
): LoanAnalysis {
    if (macro.monetaryStandard === 'fiat') {
        // Real cost = nominal rate - inflation
        const realCost = nominalInterestRate - macro.inflationRate;
        return {
            nominalRate: nominalInterestRate,
            realCost: realCost,
            attractive: realCost < 0.05, // Attractive if real cost < 5%
            explanation: `Real cost: ${(realCost * 100).toFixed(1)}% (nominal ${(nominalInterestRate * 100).toFixed(1)}% - inflation ${(macro.inflationRate * 100).toFixed(1)}%)`,
        };
    } else {
        // Bitcoin standard: real cost = nominal rate + BTC appreciation
        // If BTC appreciates 10%/year and loan is 5%, real cost is 15%
        const realCost = nominalInterestRate + macro.btcDeflationRate;
        return {
            nominalRate: nominalInterestRate,
            realCost: realCost,
            attractive: false, // Almost never attractive under Bitcoin standard
            explanation: `Real cost: ${(realCost * 100).toFixed(1)}% (nominal ${(nominalInterestRate * 100).toFixed(1)}% + BTC appreciation ${(macro.btcDeflationRate * 100).toFixed(1)}%)`,
        };
    }
}

/**
 * Calculate credit availability for a company
 */
export function calculateCreditAvailability(company: Company, macro: MacroState): number {
    if (macro.monetaryStandard === 'fiat') {
        // Credit line is 1/2 of company valuation at start of most recent year
        const valuationAtStartOfYear = company.valuationAtStartOfYear || company.valuation;
        return valuationAtStartOfYear / 2;
    } else {
        // Under Bitcoin standard, credit is rare and requires high collateral
        // Only available with Bitcoin reserves as collateral
        const btcReserves = company.portfolio?.bitcoin || 0;
        const btcValue = btcReserves * macro.assetPrices.bitcoin;
        const valuationAtStartOfYear = company.valuationAtStartOfYear || company.valuation;
        const collateralRatio = btcValue / valuationAtStartOfYear;

        // Credit line is 1/2 of valuation at start of year, but only 10% of that if significant BTC collateral
        const baseCreditLine = valuationAtStartOfYear / 2;
        return baseCreditLine * 0.1 * Math.min(1, collateralRatio * 2);
    }
}

/**
 * Calculate wage negotiation outcome
 */
export function calculateWageNegotiation(
    currentWage: number,
    macro: MacroState,
    workerMorale: number
): WageOutcome {
    if (macro.monetaryStandard === 'fiat') {
        const expectedRaise = macro.inflationRate + 0.02; // Inflation + 2%
        return {
            newWage: currentWage * (1 + expectedRaise),
            difficulty: 'normal',
        };
    } else {
        // Workers accept nominal cuts because purchasing power is stable
        const expectedCut = macro.btcDeflationRate * 0.8;
        const resistance = (100 - workerMorale) / 100;
        const actualCut = expectedCut * (1 - resistance * 0.5);

        return {
            newWage: currentWage * (1 - actualCut),
            difficulty: workerMorale > 70 ? 'easy' : 'hard',
            attritionRisk: resistance > 0.5 ? 'high' : 'low',
        };
    }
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
