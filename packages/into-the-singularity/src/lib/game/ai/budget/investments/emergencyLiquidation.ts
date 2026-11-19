import type { WeeklyBudget } from '#lib/game/types.js';
import { calculateCashRatio } from '../percentages';
import { isBitcoinTreasuryCompany, type AIDecisionContext } from '../../shared/context';
import { pushFractionalSellOrder } from './orderHelpers';

const SELL_FRACTION_WHEN_CASH_POOR = 0.25;
const PARTIAL_DE_RISK_SELL_FRACTION = 0.12;
const DE_RISK_MIN_CASH_RATIO = 0.06;
const DE_RISK_MAX_CASH_RATIO = 0.17;

export function buildEmergencyLiquidationOrders(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    const { company, macro } = context;
    const orders: WeeklyBudget['investmentOrders'] = [];
    const portfolio = company.portfolio;

    pushFractionalSellOrder(
        orders,
        portfolio.stock_index,
        macro.assetPrices.stockIndex,
        'stock_index',
        SELL_FRACTION_WHEN_CASH_POOR
    );
    pushFractionalSellOrder(orders, portfolio.gold, macro.assetPrices.gold, 'gold', SELL_FRACTION_WHEN_CASH_POOR);
    pushFractionalSellOrder(
        orders,
        portfolio.bond_index,
        macro.assetPrices.bondIndex,
        'bond_index',
        SELL_FRACTION_WHEN_CASH_POOR
    );
    pushFractionalSellOrder(
        orders,
        portfolio.real_estate,
        macro.assetPrices.realEstate,
        'real_estate',
        SELL_FRACTION_WHEN_CASH_POOR
    );

    const hasLiquidNonBitcoinAssets =
        portfolio.stock_index > 0 || portfolio.gold > 0 || portfolio.bond_index > 0 || portfolio.real_estate > 0;
    if (hasLiquidNonBitcoinAssets) return orders;

    /** Treasury archetypes skip raw BTC fire-sale here; see {@link buildTreasuryBitcoinSolvencyOrders} for cash-runway-driven sells. */
    if (isBitcoinTreasuryCompany(context)) return orders;

    pushFractionalSellOrder(
        orders,
        portfolio.bitcoin,
        macro.assetPrices.bitcoin,
        'bitcoin',
        SELL_FRACTION_WHEN_CASH_POOR
    );
    return orders;
}

/**
 * When a Bitcoin-treasury AI still holds BTC but operating cash is short of a one-year cost run-rate,
 * sell a slice of BTC to fund operations (avoids failing the cash-only delisting waiver).
 */
export function buildTreasuryBitcoinSolvencyOrders(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    if (!isBitcoinTreasuryCompany(context)) return [];
    const { company, macro } = context;
    if (macro.monetaryStandard !== 'bitcoin') return [];
    const annual = (company.dailyCosts?.total ?? 0) * 365;
    if (annual <= 0) return [];
    if (company.cash >= annual * 1.25) return [];
    const btc = company.portfolio?.bitcoin ?? 0;
    if (btc <= 0) return [];
    const orders: WeeklyBudget['investmentOrders'] = [];
    pushFractionalSellOrder(orders, btc, macro.assetPrices.bitcoin, 'bitcoin', 0.14);
    return orders;
}

/**
 * Trim non-bitcoin portfolio when cash is weak but above emergency liquidation threshold.
 */
export function buildPartialDeRiskOrders(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    const cashRatio = calculateCashRatio(context.company);
    if (cashRatio < DE_RISK_MIN_CASH_RATIO || cashRatio >= DE_RISK_MAX_CASH_RATIO) return [];

    const { company, macro } = context;
    const portfolio = company.portfolio;
    const hasLiquidNonBitcoin =
        portfolio.stock_index > 0 || portfolio.gold > 0 || portfolio.bond_index > 0 || portfolio.real_estate > 0;
    if (!hasLiquidNonBitcoin) return [];

    const orders: WeeklyBudget['investmentOrders'] = [];
    pushFractionalSellOrder(
        orders,
        portfolio.stock_index,
        macro.assetPrices.stockIndex,
        'stock_index',
        PARTIAL_DE_RISK_SELL_FRACTION
    );
    pushFractionalSellOrder(orders, portfolio.gold, macro.assetPrices.gold, 'gold', PARTIAL_DE_RISK_SELL_FRACTION);
    pushFractionalSellOrder(
        orders,
        portfolio.bond_index,
        macro.assetPrices.bondIndex,
        'bond_index',
        PARTIAL_DE_RISK_SELL_FRACTION
    );
    pushFractionalSellOrder(
        orders,
        portfolio.real_estate,
        macro.assetPrices.realEstate,
        'real_estate',
        PARTIAL_DE_RISK_SELL_FRACTION
    );
    return orders;
}
