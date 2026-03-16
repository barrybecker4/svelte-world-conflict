import type { Company, GameState, MacroState } from '../../types';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    GDP_VELOCITY_AT_BTC_TRANSITION
} from '../../constants/bitcoinConstants';
import {
    GOVERNMENT_BTC_RESERVE_FRACTION,
    MEDIAN_HOME_BTC_INITIAL,
    MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX
} from '../../constants/gameConstants';
import { calculateValuation } from '../../company/formulas';
import { getBtcSupplyInfo } from '../../market/bitcoin';
import { calculatePortfolioValue } from '../../market/investments';
import { queueCascadeTriggers } from '../eventCascades';
import { appendTriggeredEventToLog, activateEvent, findBlackSwanEvent, hasOccurredEvent, isEventActive } from './core';

export interface BitcoinStandardTransitionOptions {
    conversionPriceMultiplier?: number;
}

function getCompaniesMap(state: GameState): Map<string, Company> {
    if (state.companies instanceof Map) return state.companies;
    const companiesRecord = state.companies as Record<string, Company>;
    const companiesEntries = Object.entries(companiesRecord ?? {});
    return new Map(companiesEntries);
}

function getBondConversionEntries(companies: Map<string, Company>, bondPrice: number): Array<{ company: Company; bondDollars: number }> {
    const entries: Array<{ company: Company; bondDollars: number }> = [];
    for (const company of companies.values()) {
        const portfolio = company.portfolio;
        if (company.status !== 'active') continue;
        if (!portfolio || typeof portfolio !== 'object') continue;
        const bondQuantity = portfolio.bond_index ?? 0;
        if (bondQuantity <= 0) continue;
        entries.push({
            company,
            bondDollars: bondQuantity * bondPrice
        });
    }
    return entries;
}

function getTotalBondDollars(entries: Array<{ bondDollars: number }>): number {
    return entries.reduce((total, entry) => total + entry.bondDollars, 0);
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

function convertBondsWithoutSupplyCap(
    entries: Array<{ company: Company; bondDollars: number }>,
    effectiveBitcoinPrice: number
): void {
    for (const entry of entries) {
        const { company, bondDollars } = entry;
        clearCompanyBonds(company);
        addBitcoinToPortfolio(company, bondDollars / effectiveBitcoinPrice);
    }
}

function convertBondsWithNoAvailableBitcoin(entries: Array<{ company: Company; bondDollars: number }>): void {
    for (const entry of entries) {
        const { company, bondDollars } = entry;
        clearCompanyBonds(company);
        company.cash += bondDollars;
    }
}

function convertBondsWithRevaluedBitcoin(
    entries: Array<{ company: Company; bondDollars: number }>,
    availableBitcoin: number,
    totalBondDollars: number
): void {
    for (const entry of entries) {
        const { company, bondDollars } = entry;
        clearCompanyBonds(company);
        const bitcoinShare = availableBitcoin * (bondDollars / totalBondDollars);
        addBitcoinToPortfolio(company, bitcoinShare);
    }
}

function convertBondsToBitcoinForAllCompanies(
    state: GameState,
    effectiveBitcoinPrice: number
): number {
    const companies = getCompaniesMap(state);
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

function mergePortfolioBitcoinIntoCashForAllCompanies(state: GameState): void {
    const companies = getCompaniesMap(state);
    for (const company of companies.values()) {
        const portfolio = company.portfolio;
        if (!portfolio || typeof portfolio !== 'object') continue;
        const bitcoin = portfolio.bitcoin ?? 0;
        if (bitcoin <= 0) continue;
        company.cash += bitcoin;
        portfolio.bitcoin = 0;
    }
}

function dividePositiveFieldByBitcoinPrice(value: number, effectiveBitcoinPrice: number): number {
    if (value <= 0) return value;
    return value / effectiveBitcoinPrice;
}

function divideDefinedFieldByBitcoinPrice(value: number, effectiveBitcoinPrice: number): number {
    return value / effectiveBitcoinPrice;
}

function convertCompanyDailyCostsToBitcoin(company: Company, effectiveBitcoinPrice: number): void {
    const dailyCosts = company.dailyCosts;
    if (!dailyCosts || typeof dailyCosts !== 'object') return;
    dailyCosts.payroll = dailyCosts.payroll / effectiveBitcoinPrice;
    dailyCosts.aiServices = dailyCosts.aiServices / effectiveBitcoinPrice;
    dailyCosts.infrastructure = dailyCosts.infrastructure / effectiveBitcoinPrice;
    dailyCosts.debtService = dailyCosts.debtService / effectiveBitcoinPrice;
    dailyCosts.rdSpend = dailyCosts.rdSpend / effectiveBitcoinPrice;
    dailyCosts.marketingSpend = dailyCosts.marketingSpend / effectiveBitcoinPrice;
    dailyCosts.total = dailyCosts.total / effectiveBitcoinPrice;
}

function updateCompanySharePrice(company: Company): void {
    const sharesOutstanding = company.sharesOutstanding ?? 0;
    if (sharesOutstanding <= 0) return;
    company.sharePrice = company.valuation / sharesOutstanding;
}

function updateCompanyNetWorth(
    company: Company,
    macro: MacroState,
    companies: Map<string, Company>,
    effectiveBitcoinPrice: number
): void {
    const portfolio = company.portfolio;
    const portfolioValue = portfolio ? calculatePortfolioValue(portfolio, macro, companies) : 0;
    company.netWorth =
        company.cash +
        company.valuation +
        portfolioValue / effectiveBitcoinPrice -
        (company.totalDebt ?? 0);
}

function convertCompanyToBitcoin(
    company: Company,
    macro: MacroState,
    companies: Map<string, Company>,
    effectiveBitcoinPrice: number
): void {
    company.cash = company.cash / effectiveBitcoinPrice;
    company.totalDebt = dividePositiveFieldByBitcoinPrice(company.totalDebt, effectiveBitcoinPrice);
    company.creditUsed = dividePositiveFieldByBitcoinPrice(company.creditUsed, effectiveBitcoinPrice);
    company.creditLine = dividePositiveFieldByBitcoinPrice(company.creditLine, effectiveBitcoinPrice);
    company.valuation = divideDefinedFieldByBitcoinPrice(company.valuation, effectiveBitcoinPrice);
    company.valuationAtStartOfYear = divideDefinedFieldByBitcoinPrice(company.valuationAtStartOfYear, effectiveBitcoinPrice);
    company.trailingAnnualRevenue = dividePositiveFieldByBitcoinPrice(company.trailingAnnualRevenue, effectiveBitcoinPrice);
    company.weeklyRevenue = dividePositiveFieldByBitcoinPrice(company.weeklyRevenue, effectiveBitcoinPrice);
    company.weeklyBudgetRemaining =
        dividePositiveFieldByBitcoinPrice(company.weeklyBudgetRemaining, effectiveBitcoinPrice);
    if (company.dailyRevenue != null && company.dailyRevenue !== 0) {
        company.dailyRevenue = company.dailyRevenue / effectiveBitcoinPrice;
    }
    convertCompanyDailyCostsToBitcoin(company, effectiveBitcoinPrice);
    updateCompanySharePrice(company);
    const technologyState = company.techState;
    if (technologyState?.cumulativeRDSpend != null && technologyState.cumulativeRDSpend > 0) {
        technologyState.cumulativeRDSpend = technologyState.cumulativeRDSpend / effectiveBitcoinPrice;
    }
    updateCompanyNetWorth(company, macro, companies, effectiveBitcoinPrice);
}

function convertCashToBitcoinForAllCompanies(state: GameState, effectiveBitcoinPrice: number): void {
    if (effectiveBitcoinPrice <= 0) return;
    const companies = getCompaniesMap(state);
    for (const company of companies.values()) {
        convertCompanyToBitcoin(company, state.macro, companies, effectiveBitcoinPrice);
    }
}

function appendDebtPaydownLog(
    state: GameState,
    previousDebtToGdp: number,
    nextDebtToGdp: number
): void {
    const debtPaydownEvent = findBlackSwanEvent('bitcoin_standard');
    if (!debtPaydownEvent) return;
    const previousPercent = Math.round(previousDebtToGdp * 100);
    const nextPercent = Math.round(nextDebtToGdp * 100);
    appendTriggeredEventToLog(
        state,
        {
            ...debtPaydownEvent,
            id: 'debt_paydown',
            name: 'Debt paydown',
            description: `Governments used Bitcoin reserves to pay down debt; debt-to-GDP fell from ${previousPercent}% to ${nextPercent}%.`,
            severity: 2
        },
        'world_event'
    );
}

export function applyDebtPaydownAtBitcoinStandard(
    state: GameState,
    effectiveBitcoinPrice: number
): void {
    const macro = state.macro;
    const globalGdp = macro.globalGdp ?? 100_000_000_000_000;
    if (effectiveBitcoinPrice <= 0 || globalGdp <= 0) return;

    const companies = getCompaniesMap(state);
    const supplyInfo = getBtcSupplyInfo(macro, companies);
    const governmentReserveBitcoin = supplyInfo.maxGameHoldings * GOVERNMENT_BTC_RESERVE_FRACTION;
    const debtInBitcoin = (macro.debtToGdp * globalGdp) / effectiveBitcoinPrice;
    const bitcoinUsedForPaydown = Math.min(governmentReserveBitcoin, debtInBitcoin);
    const debtReduction = bitcoinUsedForPaydown * effectiveBitcoinPrice;
    const previousDebtToGdp = macro.debtToGdp;
    const nextDebtToGdp = Math.max(0, macro.debtToGdp - debtReduction / globalGdp);
    macro.debtToGdp = nextDebtToGdp;
    if (previousDebtToGdp === nextDebtToGdp) return;
    appendDebtPaydownLog(state, previousDebtToGdp, nextDebtToGdp);
}

function updateCompanySharePriceAtBitcoinTransition(
    company: Company,
    macro: MacroState,
    companies: Map<string, Company>
): void {
    if (company.status !== 'active') return;
    const sharesOutstanding = company.sharesOutstanding ?? 0;
    if (sharesOutstanding <= 0) return;
    const nextValuation = calculateValuation(company, macro);
    if (nextValuation <= 0) {
        if (Number.isFinite(company.sharePrice) && company.sharePrice > 0) {
            company.sharePriceAtBtcTransition = company.sharePrice;
        }
        return;
    }
    const nextSharePrice = nextValuation / sharesOutstanding;
    company.sharePriceAtBtcTransition = nextSharePrice;
    company.valuation = nextValuation;
    company.valuationAtStartOfYear = nextValuation;
    company.sharePrice = nextSharePrice;
    const portfolioValue = calculatePortfolioValue(company.portfolio, macro, companies);
    company.netWorth = company.cash + nextValuation + portfolioValue - (company.totalDebt ?? 0);
}

function setSharePriceAtBitcoinTransitionForAllCompanies(state: GameState): void {
    const companies = getCompaniesMap(state);
    for (const company of companies.values()) {
        updateCompanySharePriceAtBitcoinTransition(company, state.macro, companies);
    }
}

function convertAssetPricesToBitcoinAtTransition(
    macro: MacroState,
    effectiveBitcoinPrice: number,
    marketBitcoinPrice: number
): void {
    if (effectiveBitcoinPrice <= 0) return;
    const assetPrices = macro.assetPrices;
    const bitcoinPerDollar = 1 / effectiveBitcoinPrice;
    const realEstateIndex = assetPrices?.realEstate;
    const priceKeys: Array<keyof typeof assetPrices> = ['stockIndex', 'bondIndex', 'gold', 'realEstate'];
    for (const priceKey of priceKeys) {
        const priceValue = assetPrices[priceKey];
        if (typeof priceValue !== 'number' || priceValue <= 0) continue;
        assetPrices[priceKey] = priceValue * bitcoinPerDollar;
    }
    const medianHomeUsd =
        (typeof realEstateIndex === 'number' && realEstateIndex > 0 ? realEstateIndex : 400) *
        MEDIAN_HOME_USD_PER_REAL_ESTATE_INDEX;
    macro.medianHomePriceBtc =
        marketBitcoinPrice > 0 ? medianHomeUsd / marketBitcoinPrice : MEDIAN_HOME_BTC_INITIAL;
}

function setInitialAssetPricesFromBtcTransition(macro: MacroState): void {
    const btcPerDollar = macro.btcPerDollarAtTransition ?? 0;
    if (btcPerDollar <= 0) return;
    const p = macro.assetPrices;
    if (typeof p?.stockIndex === 'number' && p.stockIndex > 0) {
        macro.initialStockIndex = p.stockIndex / btcPerDollar;
    }
    if (typeof p?.gold === 'number' && p.gold > 0) {
        macro.initialGoldPrice = p.gold / btcPerDollar;
    }
    if (typeof p?.realEstate === 'number' && p.realEstate > 0) {
        macro.initialRealEstateIndex = p.realEstate / btcPerDollar;
    }
}

function setAssetPricesAtBtcTransition(macro: MacroState): void {
    const p = macro.assetPrices;
    if (!p) return;
    macro.assetPricesAtBtcTransition = {
        stockIndex: p.stockIndex ?? 0,
        bondIndex: p.bondIndex ?? 0,
        gold: p.gold ?? 0,
        realEstate: p.realEstate ?? 0
    };
}

function setBitcoinStandardGdpValues(macro: MacroState, effectiveBitcoinPrice: number): void {
    const globalGdp = macro.globalGdp ?? 100_000_000_000_000;
    if (effectiveBitcoinPrice <= 0) return;
    const rawGdpInBitcoin = globalGdp / effectiveBitcoinPrice;
    const circulatingSupply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const allocableSupply = circulatingSupply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const cappedGdpInBitcoin = allocableSupply * GDP_VELOCITY_AT_BTC_TRANSITION;
    macro.globalGdpBtc = Math.min(rawGdpInBitcoin, cappedGdpInBitcoin);
    if (macro.velocityOfMoney == null) {
        macro.velocityOfMoney = 1.0;
    }
    if (macro.medianHomePriceBtc == null) {
        macro.medianHomePriceBtc = MEDIAN_HOME_BTC_INITIAL;
    }
}

export function triggerBitcoinStandardEvent(
    state: GameState,
    options?: BitcoinStandardTransitionOptions
): void {
    if (hasOccurredEvent(state, 'bitcoin_standard')) return;
    const macro = state.macro;
    const marketBitcoinPrice = macro.assetPrices?.bitcoin;
    if (marketBitcoinPrice == null || marketBitcoinPrice <= 0 || !Number.isFinite(marketBitcoinPrice)) {
        throw new Error(
            `Bitcoin standard transition requires a valid assetPrices.bitcoin (got ${marketBitcoinPrice}). ` +
                'Ensure macro.assetPrices.bitcoin is set and positive before monetary standard can transition to bitcoin.'
        );
    }

    macro.monetaryStandard = 'bitcoin';
    const conversionPriceMultiplier = options?.conversionPriceMultiplier ?? 1;
    const effectiveBitcoinPrice = marketBitcoinPrice * conversionPriceMultiplier;
    const priceForRemainingFiat = convertBondsToBitcoinForAllCompanies(state, effectiveBitcoinPrice);

    convertCashToBitcoinForAllCompanies(state, priceForRemainingFiat);
    mergePortfolioBitcoinIntoCashForAllCompanies(state);
    applyDebtPaydownAtBitcoinStandard(state, effectiveBitcoinPrice);
    setBitcoinStandardGdpValues(macro, priceForRemainingFiat);

    macro.btcPerDollarAtTransition = priceForRemainingFiat > 0 ? 1 / priceForRemainingFiat : undefined;
    macro.bitcoinStandardTransitionDate = new Date(state.currentDate);

    convertAssetPricesToBitcoinAtTransition(macro, priceForRemainingFiat, marketBitcoinPrice);
    setInitialAssetPricesFromBtcTransition(macro);
    setAssetPricesAtBtcTransition(macro);
    setSharePriceAtBitcoinTransitionForAllCompanies(state);

    const event = findBlackSwanEvent('bitcoin_standard');
    if (!event || isEventActive(state, event.id)) return;
    activateEvent(state, event, []);
    appendTriggeredEventToLog(state, event, 'world_event');
}

const TRANSITION_DATE_PLACEHOLDER = '{TRANSITION_DATE}';

function formatTransitionDate(triggerDate: Date): string {
    return triggerDate.toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
}

function getTransitionDateDescription(state: GameState, description: string): string {
    if (!description.includes(TRANSITION_DATE_PLACEHOLDER)) return description;
    const pendingCascades = state.macro.pendingCascades;
    const bitcoinStandardCascade = pendingCascades.find((cascade) => cascade.eventId === 'bitcoin_standard');
    const triggerDate = bitcoinStandardCascade?.triggerDate;
    if (triggerDate != null && !Number.isNaN(triggerDate.getTime())) {
        const formattedDate = formatTransitionDate(triggerDate);
        return description.replace(TRANSITION_DATE_PLACEHOLDER, formattedDate);
    }
    return description.replace(` on ${TRANSITION_DATE_PLACEHOLDER}`, '.');
}

export function triggerBitcoinStandardApproachingEvent(state: GameState): void {
    if (hasOccurredEvent(state, 'bitcoin_standard_approaching')) return;
    const event = findBlackSwanEvent('bitcoin_standard_approaching');
    if (!event || isEventActive(state, event.id)) return;
    activateEvent(state, event, []);
    queueCascadeTriggers(event, state);
    const logDescription = getTransitionDateDescription(state, event.description);
    appendTriggeredEventToLog(state, event, 'world_event', logDescription);
}
