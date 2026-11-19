import type { Company, MacroState } from '#lib/game/types.js';
import { CHART_COLORS, MARKETS_PORTFOLIO_PIE_AUX_COLORS } from '#lib/game/macro/marketsChartAssets.js';
import { getCompanyByFounderId } from '#lib/game/utils/companyUtils.js';
import { toNumeraireForDisplay } from '#lib/game/utils/currencyDisplay.js';

/** Matches dust handling used for cost-breakdown pie (see CompanyPage). */
export const PORTFOLIO_PIE_DUST = 1e-12;

/** Slice colors use Markets CHART_COLORS (asset lines + cash). */
const SLICE_COLOR: Record<string, string> = {
    cash: CHART_COLORS.cash,
    stock_index: CHART_COLORS.stockIndex,
    bond_index: CHART_COLORS.bondIndex,
    gold: CHART_COLORS.gold,
    bitcoin: CHART_COLORS.bitcoin,
    real_estate: CHART_COLORS.realEstate,
    company_stakes: MARKETS_PORTFOLIO_PIE_AUX_COLORS.companyStakes
};

const SEGMENT_META: { key: string; label: string }[] = [
    { key: 'cash', label: 'Cash' },
    { key: 'stock_index', label: 'Stock index' },
    { key: 'bond_index', label: 'Bond index' },
    { key: 'gold', label: 'Gold' },
    { key: 'bitcoin', label: 'Bitcoin' },
    { key: 'real_estate', label: 'Real estate' },
    { key: 'company_stakes', label: 'Company stakes' }
];

function nativeHoldingValue(macro: MacroState, isBitcoinStandard: boolean, priceTimesQty: number): number {
    return isBitcoinStandard ? priceTimesQty : toNumeraireForDisplay(priceTimesQty, macro);
}

function sumCompanyStakesValue(
    company: Company,
    macro: MacroState,
    isBitcoinStandard: boolean,
    companies: Map<string, Company>
): number {
    const map = company.portfolio?.player_companies;
    if (!map || map.size === 0) return 0;
    let sum = 0;
    for (const [founderId, shares] of map) {
        if (shares <= 0) continue;
        const target = getCompanyByFounderId(companies, founderId) ?? companies.get(founderId);
        if (!target) continue;
        const native = shares * target.sharePrice;
        sum += nativeHoldingValue(macro, isBitcoinStandard, native);
    }
    return sum;
}

export interface PortfolioPieChartData {
    labels: string[];
    data: number[];
    colors: string[];
    total: number;
}

export function buildPortfolioPieChartData(
    company: Company,
    macro: MacroState,
    options?: { companies?: Map<string, Company>; includeCash?: boolean }
): PortfolioPieChartData {
    const includeCash = options?.includeCash ?? true;
    const companies = options?.companies;
    const isBitcoinStandard = macro.monetaryStandard === 'bitcoin';
    const p = company.portfolio;
    const ap = macro.assetPrices;

    const rawByKey = new Map<string, number>();

    if (includeCash) {
        rawByKey.set('cash', company.cash);
    }

    rawByKey.set('stock_index', nativeHoldingValue(macro, isBitcoinStandard, p.stock_index * (ap?.stockIndex ?? 0)));

    if (!isBitcoinStandard) {
        rawByKey.set('bond_index', toNumeraireForDisplay(p.bond_index * (ap?.bondIndex ?? 0), macro));
        rawByKey.set('bitcoin', toNumeraireForDisplay(p.bitcoin * (ap?.bitcoin ?? 0), macro));
    }

    rawByKey.set('gold', nativeHoldingValue(macro, isBitcoinStandard, p.gold * (ap?.gold ?? 0)));

    rawByKey.set('real_estate', nativeHoldingValue(macro, isBitcoinStandard, p.real_estate * (ap?.realEstate ?? 0)));

    if (companies) {
        rawByKey.set('company_stakes', sumCompanyStakesValue(company, macro, isBitcoinStandard, companies));
    }

    const labels: string[] = [];
    const data: number[] = [];
    const colors: string[] = [];

    for (const { key, label } of SEGMENT_META) {
        if (!rawByKey.has(key)) continue;
        const v = rawByKey.get(key) ?? 0;
        if (Math.abs(v) < PORTFOLIO_PIE_DUST) continue;
        labels.push(label);
        data.push(v);
        colors.push(SLICE_COLOR[key] ?? '#94a3b8');
    }

    const total = data.reduce((s, v) => s + v, 0);
    return { labels, data, colors, total };
}
