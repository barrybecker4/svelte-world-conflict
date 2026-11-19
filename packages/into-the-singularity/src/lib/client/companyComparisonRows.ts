import type { ComparisonTooltipRow } from 'shared-ui';
import type { Company, MacroState } from '#lib/game/types.js';
import { AI_STANCE_LABELS, INDUSTRIES, LOCATIONS, normalizeAiStance } from '#lib/game/constants/index.js';
import { DAYS_PER_YEAR } from '#lib/game/constants/gameConstants.js';
import { formatCorporateTaxRateDisplay } from '#lib/game/company/corporateTaxRateDisplay.js';
import { formatCompactNumber } from '#lib/utils/compactNumberFormatting.js';
import {
    formatBitcoinAmount,
    formatBitcoinAmountOrThrow,
    toNumeraireForDisplay
} from '#lib/game/utils/currencyDisplay.js';
import { formatEmployeeCount, getCompanyByFounderId } from '#lib/game/utils/companyUtils.js';
import { getAiDifficultyDisplayValue } from '#lib/game/ai/shared/aiDifficultyDisplay.js';

export function sortCompaniesForComparison(companies: Company[], viewerFounderId: string | null): Company[] {
    const list = [...companies];
    if (!viewerFounderId) return list;
    const idx = list.findIndex(c => c.founderId === viewerFounderId);
    if (idx <= 0) return list;
    const [viewer] = list.splice(idx, 1);
    return [viewer, ...list];
}

function row(c: Company, viewerFounderId: string | null, value: string): ComparisonTooltipRow {
    return {
        companyName: c.name,
        value,
        isViewer: viewerFounderId != null && c.founderId === viewerFounderId
    };
}

function cashOrLiquidBtc(c: Company, macro: MacroState): number {
    const isBitcoinStandard = macro.monetaryStandard === 'bitcoin';
    const btcPrice = macro.assetPrices?.bitcoin ?? 0;
    if (isBitcoinStandard) return c.cash;
    return btcPrice > 0 ? c.cash / btcPrice + (c.portfolio?.bitcoin ?? 0) : 0;
}

/** Matches PortfolioPanel: under fiat path uses toNumeraireForDisplay on price×qty product. */
function formatPortfolioHoldingDisplayValue(
    macro: MacroState,
    formatCurrency: (amount: number | null | undefined) => string,
    priceTimesQty: number
): string {
    const v = macro.monetaryStandard === 'bitcoin' ? priceTimesQty : toNumeraireForDisplay(priceTimesQty, macro);
    return formatCurrency(v);
}

export function comparisonRowsIndustry(sorted: Company[], viewerFounderId: string | null): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, INDUSTRIES[c.industry]?.name || c.industry));
}

export function comparisonRowsLocation(sorted: Company[], viewerFounderId: string | null): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, LOCATIONS[c.location]?.name || c.location));
}

export function comparisonRowsMarketShare(sorted: Company[], viewerFounderId: string | null): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, `${c.marketShare.toFixed(3)}%`));
}

export function comparisonRowsProductQuality(
    sorted: Company[],
    viewerFounderId: string | null
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, `${c.productQuality.toFixed(1)}/100`));
}

export function comparisonRowsBrandStrength(sorted: Company[], viewerFounderId: string | null): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, `${c.brandStrength.toFixed(1)}/100`));
}

export function comparisonRowsAiStance(sorted: Company[], viewerFounderId: string | null): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, c.isAI ? AI_STANCE_LABELS[normalizeAiStance(c.aiStance)] : '—'));
}

export function comparisonRowsAiDifficulty(sorted: Company[], viewerFounderId: string | null): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, c.isAI ? getAiDifficultyDisplayValue(c) : '—'));
}

export function comparisonRowsSharePrice(
    sorted: Company[],
    viewerFounderId: string | null,
    formatSharePrice: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatSharePrice(c.sharePrice)));
}

export function comparisonRowsDailyCostTotal(
    sorted: Company[],
    viewerFounderId: string | null,
    formatCurrency: (amount: number) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatCurrency(c.dailyCosts.total)));
}

function formatFinancialCash(
    c: Company,
    macro: MacroState | null,
    formatCurrency: (amount: number | null | undefined) => string
): string {
    if (macro?.monetaryStandard === 'bitcoin') {
        return formatBitcoinAmountOrThrow(c.cash, macro, 'Cash');
    }
    return formatCurrency(c.cash);
}

function formatFinancialCreditLine(
    c: Company,
    macro: MacroState | null,
    formatCurrency: (amount: number | null | undefined) => string
): string {
    const line = c.creditLine ?? 0;
    if (macro?.monetaryStandard === 'bitcoin') {
        return formatBitcoinAmountOrThrow(line, macro, 'Credit line', 'none');
    }
    return formatCurrency(line);
}

function formatFinancialCreditAvailable(
    c: Company,
    macro: MacroState | null,
    formatCurrency: (amount: number | null | undefined) => string
): string {
    const avail = (c.creditLine ?? 0) - (c.creditUsed ?? 0);
    if (macro?.monetaryStandard === 'bitcoin') {
        return formatBitcoinAmountOrThrow(avail, macro, 'Credit available', 'none');
    }
    return formatCurrency(avail);
}

function formatFinancialTotalDebt(
    c: Company,
    macro: MacroState | null,
    formatCurrency: (amount: number | null | undefined) => string
): string {
    const d = c.totalDebt ?? 0;
    if (macro?.monetaryStandard === 'bitcoin') {
        return formatBitcoinAmountOrThrow(d, macro, 'Total debt', 'none');
    }
    return formatCurrency(d);
}

function formatFinancialValuation(
    c: Company,
    macro: MacroState | null,
    formatCurrency: (amount: number | null | undefined) => string
): string {
    if (macro?.monetaryStandard === 'bitcoin') {
        return formatBitcoinAmountOrThrow(c.valuation, macro, 'Valuation', 'none');
    }
    return formatCurrency(c.valuation);
}

function formatFinancialNetWorth(
    c: Company,
    macro: MacroState | null,
    formatCurrency: (amount: number | null | undefined) => string
): string {
    if (macro?.monetaryStandard === 'bitcoin') {
        return formatBitcoinAmountOrThrow(c.netWorth, macro, 'Net worth', 'none');
    }
    return formatCurrency(c.netWorth);
}

export function comparisonRowsFinancialCash(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState | null,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatFinancialCash(c, macro, formatCurrency)));
}

export function comparisonRowsFinancialCreditLine(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState | null,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatFinancialCreditLine(c, macro, formatCurrency)));
}

export function comparisonRowsFinancialCreditAvailable(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState | null,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatFinancialCreditAvailable(c, macro, formatCurrency)));
}

export function comparisonRowsFinancialTotalDebt(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState | null,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatFinancialTotalDebt(c, macro, formatCurrency)));
}

export function comparisonRowsFinancialDailyRevenue(
    sorted: Company[],
    viewerFounderId: string | null,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatCurrency(c.dailyRevenue)));
}

export function comparisonRowsFinancialDailyCosts(
    sorted: Company[],
    viewerFounderId: string | null,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatCurrency(c.dailyCosts.total)));
}

export function comparisonRowsFinancialDailyProfit(
    sorted: Company[],
    viewerFounderId: string | null,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatCurrency(c.dailyRevenue - c.dailyCosts.total)));
}

export function comparisonRowsFinancialAnnualRevenue(
    sorted: Company[],
    viewerFounderId: string | null,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => {
        const annual = c.trailingAnnualRevenue || c.dailyRevenue * DAYS_PER_YEAR;
        return row(c, viewerFounderId, formatCurrency(annual));
    });
}

export function comparisonRowsFinancialValuation(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState | null,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatFinancialValuation(c, macro, formatCurrency)));
}

export function comparisonRowsFinancialNetWorth(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState | null,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatFinancialNetWorth(c, macro, formatCurrency)));
}

export function comparisonRowsFinancialProfitMargin(
    sorted: Company[],
    viewerFounderId: string | null
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, `${(c.profitMargin * 100).toFixed(1)}%`));
}

export function comparisonRowsFinancialCorporateTaxRate(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState | null
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatCorporateTaxRateDisplay(c, macro)));
}

export function comparisonRowsFinancialHumanEmployees(
    sorted: Company[],
    viewerFounderId: string | null
): ComparisonTooltipRow[] {
    return sorted.map(c => row(c, viewerFounderId, formatEmployeeCount(c.humanEmployees)));
}

export function comparisonRowsPortfolioCash(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    const isBitcoinStandard = macro.monetaryStandard === 'bitcoin';
    return sorted.map(c => {
        if (isBitcoinStandard) {
            const btc = cashOrLiquidBtc(c, macro);
            return row(c, viewerFounderId, formatBitcoinAmountOrThrow(btc, macro, 'Cash'));
        }
        return row(c, viewerFounderId, formatCurrency(c.cash));
    });
}

export function comparisonRowsPortfolioStockIndex(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => {
        const qty = `${formatCompactNumber(c.portfolio.stock_index)} shares`;
        const product = c.portfolio.stock_index * macro.assetPrices.stockIndex;
        const val = formatPortfolioHoldingDisplayValue(macro, formatCurrency, product);
        return row(c, viewerFounderId, `${qty} · ${val}`);
    });
}

export function comparisonRowsPortfolioBondIndex(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => {
        const qty = `${formatCompactNumber(c.portfolio.bond_index)} shares`;
        const product = c.portfolio.bond_index * macro.assetPrices.bondIndex;
        const val = formatPortfolioHoldingDisplayValue(macro, formatCurrency, product);
        return row(c, viewerFounderId, `${qty} · ${val}`);
    });
}

export function comparisonRowsPortfolioGold(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => {
        const qty = `${formatCompactNumber(c.portfolio.gold)} oz`;
        const product = c.portfolio.gold * macro.assetPrices.gold;
        const val = formatPortfolioHoldingDisplayValue(macro, formatCurrency, product);
        return row(c, viewerFounderId, `${qty} · ${val}`);
    });
}

export function comparisonRowsPortfolioBitcoin(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => {
        const btcStr = formatBitcoinAmount(c.portfolio.bitcoin);
        const val = formatCurrency(toNumeraireForDisplay(c.portfolio.bitcoin * macro.assetPrices.bitcoin, macro));
        return row(c, viewerFounderId, `${btcStr} · ${val}`);
    });
}

export function comparisonRowsPortfolioRealEstate(
    sorted: Company[],
    viewerFounderId: string | null,
    macro: MacroState,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    return sorted.map(c => {
        const qty = `${formatCompactNumber(c.portfolio.real_estate)} units`;
        const product = c.portfolio.real_estate * macro.assetPrices.realEstate;
        const val = formatPortfolioHoldingDisplayValue(macro, formatCurrency, product);
        return row(c, viewerFounderId, `${qty} · ${val}`);
    });
}

/**
 * Shares each company holds in the company founded by targetFounderId.
 */
export function comparisonRowsStakesInTarget(
    sorted: Company[],
    viewerFounderId: string | null,
    targetFounderId: string,
    companiesMap: Map<string, Company>,
    macro: MacroState,
    formatCurrency: (amount: number | null | undefined) => string
): ComparisonTooltipRow[] {
    const isBitcoinStandard = macro.monetaryStandard === 'bitcoin';
    const targetCompany = getCompanyByFounderId(companiesMap, targetFounderId);
    const outstanding = targetCompany?.sharesOutstanding ?? 0;

    return sorted.map(c => {
        const shares = c.portfolio?.player_companies?.get(targetFounderId) ?? 0;
        const pct = outstanding > 0 ? (100 * shares) / outstanding : 0;
        const line1 = `${formatCompactNumber(shares)} shares` + (outstanding > 0 ? ` (${pct.toFixed(1)}%)` : '');
        const price = targetCompany?.sharePrice ?? 0;
        const native = shares * price;
        const val = formatCurrency(isBitcoinStandard ? native : toNumeraireForDisplay(native, macro));
        return row(c, viewerFounderId, `${line1} · ${val}`);
    });
}
