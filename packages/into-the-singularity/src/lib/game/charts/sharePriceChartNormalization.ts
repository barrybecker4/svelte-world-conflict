import { deserializeDate } from '$lib/game/utils/serializationUtils';

function toPositiveNumber(value: number): number | null {
    if (!Number.isFinite(value) || value <= 0) return null;
    return value;
}

function normalizePreTransitionSharePrice(
    price: number,
    pointDate: Date,
    btcPerDollarAtTransition: number,
    transitionDate: Date
): number {
    if (pointDate >= transitionDate) return price;
    return price * btcPerDollarAtTransition;
}

function getTransitionDate(
    btcPerDollarAtTransition?: number,
    bitcoinStandardTransitionDate?: Date | string | null
): Date | null {
    const conversionRate = toPositiveNumber(btcPerDollarAtTransition ?? 0);
    if (conversionRate === null) return null;
    if (bitcoinStandardTransitionDate == null) return null;
    return deserializeDate(bitcoinStandardTransitionDate);
}

export function getValidPositiveNumber(value: number): number | null {
    return toPositiveNumber(value);
}

export function getStartOfYearSharePrice(
    valuationAtStartOfYear: number,
    sharesOutstanding: number
): number | null {
    const validValuation = toPositiveNumber(valuationAtStartOfYear);
    if (validValuation === null) return null;
    const validSharesOutstanding = toPositiveNumber(sharesOutstanding);
    if (validSharesOutstanding === null) return null;
    return validValuation / validSharesOutstanding;
}

export function normalizeHistoricalSharePrice(
    price: number,
    pointDate: Date,
    btcPerDollarAtTransition?: number,
    bitcoinStandardTransitionDate?: Date | string | null
): number | null {
    const validPrice = toPositiveNumber(price);
    if (validPrice === null) return null;
    const transitionDate = getTransitionDate(
        btcPerDollarAtTransition,
        bitcoinStandardTransitionDate
    );
    if (transitionDate === null) return validPrice;
    const conversionRate = toPositiveNumber(btcPerDollarAtTransition ?? 0);
    if (conversionRate === null) return validPrice;
    return normalizePreTransitionSharePrice(validPrice, pointDate, conversionRate, transitionDate);
}
