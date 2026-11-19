/**
 * Pure dividend-related rules shared between server (action handler, weekly
 * processor) and client (Allocate page UI). No server-only imports here so the
 * UI can safely depend on this module.
 */

import type { Company } from '#lib/game/types.js';

const DAYS_PER_WEEK = 7;

/** Hard upper bound on weekly-net-income share that can be paid out as a dividend. */
export const MAX_DIVIDEND_RATE_PERCENT = 7;

/**
 * Approximate weekly net income from the most recent weekly accumulation.
 * Assumes daily costs were roughly constant across the week (true to the
 * extent the budget was unchanged); negative values are returned as-is so
 * callers can decide how to react.
 */
export function computeWeeklyNetIncome(company: Company): number {
    const weeklyRevenue = company.weeklyRevenue ?? 0;
    const weeklyCosts = (company.dailyCosts?.total ?? 0) * DAYS_PER_WEEK;
    return weeklyRevenue - weeklyCosts;
}

/**
 * A company is "in distress" when a dividend would compound balance-sheet risk:
 *   - net liquid treasury is negative.
 *
 * In distress, the action handler force-clamps any non-zero requested rate to
 * 0, and the UI disables the slider.
 *
 * Why this is liquidity-only (not leverage-ratio based):
 * - Players should be able to choose dividends when they are cash-solvent even
 *   with high debt (that tradeoff is already reflected in runway and risk).
 * - During/after BTC-standard transitions, ratio-based checks can remain
 *   sticky and unintuitively lock the slider at 0 despite strong treasury.
 */
export function computeLiquidTreasury(company: Company): number {
    const cash = company.cash ?? 0;
    const btcTreasury = company.portfolio?.bitcoin ?? 0;
    const availableCredit = Math.max(0, (company.creditLine ?? 0) - (company.creditUsed ?? 0));
    return cash + btcTreasury + availableCredit;
}

export function isCompanyInDistressForDividends(company: Company): boolean {
    return computeLiquidTreasury(company) < 0;
}
