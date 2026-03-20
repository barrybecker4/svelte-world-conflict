import type { Company, GameState } from '$lib/game/types';
import { getBtcSupplyInfo } from '$lib/game/market/bitcoin';
import { resolveCompaniesMap } from '$lib/game/state/resolveCompaniesMap';

export interface BondConversionEntry {
    company: Company;
    bondDollars: number;
}

export function getBondConversionEntries(
    companies: Map<string, Company>,
    bondPrice: number
): BondConversionEntry[] {
    const entries: BondConversionEntry[] = [];
    for (const company of companies.values()) {
        const portfolio = company.portfolio;
        if (company.status !== 'active') continue;
        if (!portfolio || typeof portfolio !== 'object') continue;

        const bondQuantity = portfolio.bond_index ?? 0;
        if (bondQuantity <= 0) continue;
        entries.push({ company, bondDollars: bondQuantity * bondPrice });
    }
    return entries;
}

function clearCompanyBonds(company: Company): void {
    const portfolio = company.portfolio;
    if (!portfolio) return;
    portfolio.bond_index = 0;
}

function addBitcoinToPortfolio(company: Company, bitcoinAmount: number): void {
    const portfolio = company.portfolio;
    if (!portfolio) return;
    portfolio.bitcoin = (portfolio.bitcoin ?? 0) + bitcoinAmount;
}

function getTotalBondDollars(entries: BondConversionEntry[]): number {
    return entries.reduce((total, entry) => total + entry.bondDollars, 0);
}

function convertBondsWithoutSupplyCap(entries: BondConversionEntry[], effectiveBitcoinPrice: number): void {
    for (const entry of entries) {
        clearCompanyBonds(entry.company);
        addBitcoinToPortfolio(entry.company, entry.bondDollars / effectiveBitcoinPrice);
    }
}

function convertBondsWithNoAvailableBitcoin(entries: BondConversionEntry[]): void {
    for (const entry of entries) {
        clearCompanyBonds(entry.company);
        entry.company.cash += entry.bondDollars;
    }
}

export function convertBondsWithRevaluedBitcoin(
    entries: BondConversionEntry[],
    availableBitcoin: number,
    totalBondDollars: number
): void {
    for (const entry of entries) {
        clearCompanyBonds(entry.company);
        const bitcoinShare = availableBitcoin * (entry.bondDollars / totalBondDollars);
        addBitcoinToPortfolio(entry.company, bitcoinShare);
    }
}

export function convertBondsToBitcoinForAllCompanies(
    state: GameState,
    effectiveBitcoinPrice: number
): number {
    const companies = resolveCompaniesMap(state);
    const macro = state.macro;
    const bondPrice = macro.assetPrices?.bondIndex ?? 0;
    if (bondPrice <= 0 || effectiveBitcoinPrice <= 0) return effectiveBitcoinPrice;

    const supplyInfo = getBtcSupplyInfo(macro, companies);
    const availableBitcoin = Math.max(0, supplyInfo.maxGameHoldings - supplyInfo.totalHeld);
    const entries = getBondConversionEntries(companies, bondPrice);
    const totalBondDollars = getTotalBondDollars(entries);
    if (totalBondDollars <= 0) return effectiveBitcoinPrice;

    const totalBitcoinAtEffectivePrice = totalBondDollars / effectiveBitcoinPrice;
    if (totalBitcoinAtEffectivePrice <= availableBitcoin) {
        convertBondsWithoutSupplyCap(entries, effectiveBitcoinPrice);
        return effectiveBitcoinPrice;
    }
    if (availableBitcoin <= 0) {
        convertBondsWithNoAvailableBitcoin(entries);
        return effectiveBitcoinPrice;
    }

    const revaluedBitcoinPrice = totalBondDollars / availableBitcoin;
    convertBondsWithRevaluedBitcoin(entries, availableBitcoin, totalBondDollars);
    if (macro.assetPrices) {
        macro.assetPrices.bitcoin = revaluedBitcoinPrice;
    }
    return revaluedBitcoinPrice;
}
