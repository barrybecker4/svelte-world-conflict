/**
 * Fetch initial BTC and gold prices for a given date from external APIs.
 * Used when creating a new game to set initialAssetPrices from real data.
 * Returns a partial result when only one asset succeeds so callers can apply
 * whichever prices are available and fall back to defaults for the rest.
 */

import { logger } from 'multiplayer-framework/shared';

const FETCH_TIMEOUT_MS = 4000;
const USER_AGENT = 'into-the-singularity/1.0 (+https://barrybecker4.org)';

const MIN_BTC_PRICE = 1000;
const MAX_BTC_PRICE = 10_000_000;
const MIN_GOLD_PER_OZ = 500;
const MAX_GOLD_PER_OZ = 20_000;

function isSameCalendarDay(a: Date, b: Date): boolean {
    return (
        a.getUTCFullYear() === b.getUTCFullYear() &&
        a.getUTCMonth() === b.getUTCMonth() &&
        a.getUTCDate() === b.getUTCDate()
    );
}

function toYYYYMMDD(d: Date): string {
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function isValidBtcPrice(price: unknown): price is number {
    return typeof price === 'number' && Number.isFinite(price) && price >= MIN_BTC_PRICE && price <= MAX_BTC_PRICE;
}

function isValidGoldPrice(price: unknown): price is number {
    return (
        typeof price === 'number' && Number.isFinite(price) && price >= MIN_GOLD_PER_OZ && price <= MAX_GOLD_PER_OZ
    );
}

function errorMessage(err: unknown): string {
    if (err instanceof Error) return err.message;
    return String(err);
}

async function fetchWithTimeout(url: string): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        return await fetch(url, {
            signal: controller.signal,
            headers: { Accept: 'application/json', 'User-Agent': USER_AGENT }
        });
    } finally {
        clearTimeout(timeoutId);
    }
}

async function fetchBtcFromCoinGeckoSpot(): Promise<number | null> {
    const url = 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd';
    try {
        const res = await fetchWithTimeout(url);
        if (!res.ok) {
            logger.warn(`[fetchInitialAssetPrices] CoinGecko spot HTTP ${res.status}`);
            return null;
        }
        const data = (await res.json()) as { bitcoin?: { usd?: number } };
        const price = data?.bitcoin?.usd;
        if (!isValidBtcPrice(price)) {
            logger.warn(`[fetchInitialAssetPrices] CoinGecko spot out of range: ${String(price)}`);
            return null;
        }
        return price;
    } catch (err) {
        logger.warn(`[fetchInitialAssetPrices] CoinGecko spot failed: ${errorMessage(err)}`);
        return null;
    }
}

async function fetchBtcFromCoinbaseSpot(): Promise<number | null> {
    const url = 'https://api.coinbase.com/v2/prices/BTC-USD/spot';
    try {
        const res = await fetchWithTimeout(url);
        if (!res.ok) {
            logger.warn(`[fetchInitialAssetPrices] Coinbase spot HTTP ${res.status}`);
            return null;
        }
        const data = (await res.json()) as { data?: { amount?: string } };
        const parsed = data?.data?.amount != null ? Number(data.data.amount) : NaN;
        if (!isValidBtcPrice(parsed)) {
            logger.warn(`[fetchInitialAssetPrices] Coinbase spot out of range: ${String(data?.data?.amount)}`);
            return null;
        }
        return parsed;
    } catch (err) {
        logger.warn(`[fetchInitialAssetPrices] Coinbase spot failed: ${errorMessage(err)}`);
        return null;
    }
}

async function fetchBtcFromCoinGeckoHistory(date: Date): Promise<number | null> {
    const dd = String(date.getUTCDate()).padStart(2, '0');
    const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = date.getUTCFullYear();
    const dateStr = `${dd}-${mm}-${yyyy}`;
    const url = `https://api.coingecko.com/api/v3/coins/bitcoin/history?date=${dateStr}`;
    try {
        const res = await fetchWithTimeout(url);
        if (!res.ok) {
            logger.warn(`[fetchInitialAssetPrices] CoinGecko history HTTP ${res.status} for ${dateStr}`);
            return null;
        }
        const data = (await res.json()) as { market_data?: { current_price?: { usd?: number } } };
        const price = data?.market_data?.current_price?.usd;
        if (!isValidBtcPrice(price)) {
            logger.warn(`[fetchInitialAssetPrices] CoinGecko history out of range for ${dateStr}: ${String(price)}`);
            return null;
        }
        return price;
    } catch (err) {
        logger.warn(`[fetchInitialAssetPrices] CoinGecko history failed for ${dateStr}: ${errorMessage(err)}`);
        return null;
    }
}

async function fetchBtcPrice(date: Date): Promise<number | null> {
    const now = new Date();
    if (isSameCalendarDay(date, now)) {
        const fromCoinGecko = await fetchBtcFromCoinGeckoSpot();
        if (fromCoinGecko != null) return fromCoinGecko;
        return fetchBtcFromCoinbaseSpot();
    }
    return fetchBtcFromCoinGeckoHistory(date);
}

interface GoldApiEntry {
    date: string;
    price: number;
    source?: string;
}

async function fetchGoldPrice(date: Date): Promise<number | null> {
    try {
        const res = await fetchWithTimeout('https://freegoldapi.com/data/latest.json');
        if (!res.ok) {
            logger.warn(`[fetchInitialAssetPrices] Gold API HTTP ${res.status}`);
            return null;
        }
        const raw = await res.json();
        const arr = Array.isArray(raw) ? (raw as GoldApiEntry[]) : null;
        if (!arr || arr.length === 0) {
            logger.warn('[fetchInitialAssetPrices] Gold API returned empty payload');
            return null;
        }
        const target = toYYYYMMDD(date);
        let best: GoldApiEntry | null = null;
        let bestDate = '';
        for (const entry of arr) {
            const d = String(entry.date).slice(0, 10);
            if (d > target) continue;
            if (d === target) {
                best = entry;
                break;
            }
            if (!best || d > bestDate) {
                best = entry;
                bestDate = d;
            }
        }
        if (!best || !isValidGoldPrice(best.price)) {
            logger.warn(
                `[fetchInitialAssetPrices] Gold price missing or out of range for ${target}: ${String(best?.price)}`
            );
            return null;
        }
        return best.price;
    } catch (err) {
        logger.warn(`[fetchInitialAssetPrices] Gold fetch failed: ${errorMessage(err)}`);
        return null;
    }
}

export interface InitialAssetPricesResult {
    bitcoinPrice?: number;
    goldPerOz?: number;
}

/**
 * Fetch BTC and/or gold prices for the given date.
 * Returns null when both fail; otherwise a partial object with whichever succeeded.
 * Caller should fall back to default initialAssetPrices for missing fields.
 */
export async function fetchBtcAndGoldForDate(date: Date): Promise<InitialAssetPricesResult | null> {
    const [btc, gold] = await Promise.all([fetchBtcPrice(date), fetchGoldPrice(date)]);
    if (btc == null && gold == null) {
        logger.warn('[fetchInitialAssetPrices] Both BTC and gold fetches failed; using defaults');
        return null;
    }
    const result: InitialAssetPricesResult = {};
    if (btc != null) result.bitcoinPrice = btc;
    if (gold != null) result.goldPerOz = gold;
    logger.info(
        `[fetchInitialAssetPrices] Fetched prices for ${toYYYYMMDD(date)}:` +
            ` btc=${btc != null ? btc : 'default'} gold=${gold != null ? gold : 'default'}`
    );
    return result;
}
