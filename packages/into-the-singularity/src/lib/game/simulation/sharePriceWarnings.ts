import type { GameState } from '#lib/game/types.js';
import type { Company, GameEvent, MacroState } from '#lib/game/types.js';
import { appendEvent } from '#lib/game/utils/eventLogUtils.js';
import { v4 as uuidv4 } from 'uuid';
import {
    STOCK_PRICE_WARNING_GRACE_PERIOD_DAYS,
    SHARE_PRICE_WARNING_POST_BTC_TRANSITION_GRACE_DAYS
} from '#lib/game/constants/gameConstants.js';
import { SHARE_PRICE_WARNING_BASELINE_RATIO } from '#lib/game/constants/bitcoinConstants.js';

const MS_PER_DAY = 86400000;

/**
 * True during the first SHARE_PRICE_WARNING_POST_BTC_TRANSITION_GRACE_DAYS in-game days after
 * bitcoinStandardTransitionDate (Bitcoin standard only). Suppresses share-price warning emissions.
 */
export function isWithinPostBitcoinStandardSharePriceWarningGrace(
    macro: MacroState | null | undefined,
    currentDate: Date
): boolean {
    if (!macro || macro.monetaryStandard !== 'bitcoin') return false;
    const t = macro.bitcoinStandardTransitionDate;
    if (t == null) return false;
    const transition = t instanceof Date ? t : new Date(t as string);
    const daysSince = Math.floor((currentDate.getTime() - transition.getTime()) / MS_PER_DAY);
    if (daysSince < 0) return false;
    return daysSince < SHARE_PRICE_WARNING_POST_BTC_TRANSITION_GRACE_DAYS;
}

/** Cooldown: at most one share price warning (any company) every 6 months. Persisted via event log. */
export const SHARE_PRICE_WARNING_COOLDOWN_MS = 180 * 24 * 60 * 60 * 1000;

/** Returns timestamp (ms) of most recent share_price_warning in event log, or null if none. */
export function getLastSharePriceWarningTimestampMs(eventLog: GameEvent[]): number | null {
    const warnings = eventLog.filter(e => e.type === 'share_price_warning');
    if (warnings.length === 0) return null;
    let latestMs = 0;
    for (const w of warnings) {
        const ts = w.timestamp instanceof Date ? w.timestamp.getTime() : new Date(w.timestamp as string).getTime();
        if (ts > latestMs) latestMs = ts;
    }
    return latestMs;
}

/** True if we should not emit a share price warning (last one was within cooldown). Uses event log so it persists across restarts. */
export function isSharePriceWarningOnCooldown(eventLog: GameEvent[], nowMs: number): boolean {
    const lastMs = getLastSharePriceWarningTimestampMs(eventLog);
    if (lastMs == null) return false;
    return nowMs - lastMs < SHARE_PRICE_WARNING_COOLDOWN_MS;
}

export const SHARE_PRICE_WARNING_ACTION_SUFFIX =
    ' Consider buybacks, raising dividends, or reviewing expense allocations if pressure persists.';

export function isSharePriceInDangerZone(
    sharePrice: number,
    baselineSharePrice: number,
    isBitcoinStandard: boolean
): boolean {
    if (isBitcoinStandard) {
        return baselineSharePrice > 0 && sharePrice < baselineSharePrice * SHARE_PRICE_WARNING_BASELINE_RATIO;
    }
    return sharePrice < 1;
}

export function shouldEmitSharePriceWarningCrossing(
    previousPrice: number,
    sharePrice: number,
    baselineSharePrice: number,
    isBitcoinStandard: boolean
): boolean {
    if (isBitcoinStandard) {
        return (
            baselineSharePrice > 0 &&
            sharePrice < baselineSharePrice * SHARE_PRICE_WARNING_BASELINE_RATIO &&
            previousPrice >= baselineSharePrice * SHARE_PRICE_WARNING_BASELINE_RATIO
        );
    }
    return previousPrice >= 1 && sharePrice < 0.99;
}

export function getSharePriceWarningDescription(
    companyName: string,
    sharePrice: number,
    isBitcoinStandard: boolean
): string {
    const ratioPercent = Math.round(SHARE_PRICE_WARNING_BASELINE_RATIO * 100);
    if (isBitcoinStandard) {
        return `${companyName}'s nominal BTC share price has fallen to ${ratioPercent}% or less of its deflation-adjusted reference (current: ${sharePrice.toFixed(6)} BTC/share). That can reflect Bitcoin's increasing purchasing power as much as weaker fundamentals; sustained lows increase delisting risk.`;
    }
    return `${companyName}'s stock has dropped below $1 (current: $${sharePrice.toFixed(4)}). Prolonged lows increase bankruptcy risk.`;
}

function appendSharePriceWarningEvent(
    state: GameState,
    company: Company,
    sharePrice: number,
    description: string
): void {
    appendEvent(state, {
        id: uuidv4(),
        type: 'share_price_warning',
        timestamp: new Date(state.currentDate),
        title: 'Stock Price Warning',
        description: description + SHARE_PRICE_WARNING_ACTION_SUFFIX,
        companyId: company.id,
        companyName: company.name,
        data: { sharePrice }
    });
}

export function wouldCompanyEmitSharePriceWarning(
    company: Company,
    tickCount: number,
    sharePriceStartOfDay: number,
    previousPrice: number,
    sharePriceAfterUpdate: number,
    baselineSharePrice: number,
    isBitcoinStandard: boolean,
    nowMs: number,
    lastWarnedByCompany: Map<string, number>
): boolean {
    if (tickCount < STOCK_PRICE_WARNING_GRACE_PERIOD_DAYS || company.status !== 'active') return false;
    const lastWarnedMs = lastWarnedByCompany.get(company.id);
    const cooldownExpired = lastWarnedMs == null || nowMs - lastWarnedMs >= SHARE_PRICE_WARNING_COOLDOWN_MS;
    if (!cooldownExpired) return false;
    const startOfDayWouldEmit = isSharePriceInDangerZone(sharePriceStartOfDay, baselineSharePrice, isBitcoinStandard);
    const crossingWouldEmit = shouldEmitSharePriceWarningCrossing(
        previousPrice,
        sharePriceAfterUpdate,
        baselineSharePrice,
        isBitcoinStandard
    );
    return startOfDayWouldEmit || crossingWouldEmit;
}

export function appendSummarySharePriceWarning(state: GameState, companies: Company[]): void {
    if (companies.length === 0) return;
    const ratioPercent = Math.round(SHARE_PRICE_WARNING_BASELINE_RATIO * 100);
    const names = companies.map(c => c.name).join(', ');
    const companyIds = companies.map(c => c.id);
    const isBitcoinStandard = state.macro?.monetaryStandard === 'bitcoin';
    const description = isBitcoinStandard
        ? `The following companies' nominal BTC share prices have fallen to ${ratioPercent}% or less of their deflation-adjusted reference: ${names}. This may be partly due to Bitcoin's purchasing power; sustained weakness raises delisting risk.${SHARE_PRICE_WARNING_ACTION_SUFFIX}`
        : `The following companies' stocks have dropped below $1: ${names}. Prolonged lows increase bankruptcy risk.${SHARE_PRICE_WARNING_ACTION_SUFFIX}`;
    appendEvent(state, {
        id: uuidv4(),
        type: 'share_price_warning',
        timestamp: new Date(state.currentDate),
        title: 'Stock Price Warning',
        description,
        data: { companyCount: companies.length, companyIds }
    });
}

export function tryEmitStartOfDayWarning(
    state: GameState,
    company: Company,
    tickCount: number,
    sharePriceStartOfDay: number,
    baselineSharePrice: number,
    isBitcoinStandard: boolean,
    nowMs: number,
    lastWarnedByCompany: Map<string, number>
): void {
    if (tickCount < STOCK_PRICE_WARNING_GRACE_PERIOD_DAYS || company.status !== 'active') return;
    if (isWithinPostBitcoinStandardSharePriceWarningGrace(state.macro, state.currentDate)) return;
    const lastWarnedMs = lastWarnedByCompany.get(company.id);
    const cooldownExpired = lastWarnedMs == null || nowMs - lastWarnedMs >= SHARE_PRICE_WARNING_COOLDOWN_MS;
    if (!cooldownExpired) return;
    if (!isSharePriceInDangerZone(sharePriceStartOfDay, baselineSharePrice, isBitcoinStandard)) return;
    const description = getSharePriceWarningDescription(company.name, sharePriceStartOfDay, isBitcoinStandard);
    appendSharePriceWarningEvent(state, company, sharePriceStartOfDay, description);
    lastWarnedByCompany.set(company.id, nowMs);
}

export function tryEmitCrossingWarning(
    state: GameState,
    company: Company,
    tickCount: number,
    previousPrice: number,
    sharePrice: number,
    baselineSharePrice: number,
    isBitcoinStandard: boolean,
    nowMs: number,
    lastWarnedByCompany: Map<string, number>
): void {
    if (tickCount < STOCK_PRICE_WARNING_GRACE_PERIOD_DAYS || company.status === 'bankrupt') return;
    if (isWithinPostBitcoinStandardSharePriceWarningGrace(state.macro, state.currentDate)) return;
    if (!shouldEmitSharePriceWarningCrossing(previousPrice, sharePrice, baselineSharePrice, isBitcoinStandard)) return;
    const lastWarnedMs = lastWarnedByCompany.get(company.id);
    const cooldownExpired = lastWarnedMs == null || nowMs - lastWarnedMs >= SHARE_PRICE_WARNING_COOLDOWN_MS;
    if (!cooldownExpired) return;
    const description = getSharePriceWarningDescription(company.name, sharePrice, isBitcoinStandard);
    appendSharePriceWarningEvent(state, company, sharePrice, description);
    lastWarnedByCompany.set(company.id, nowMs);
}
