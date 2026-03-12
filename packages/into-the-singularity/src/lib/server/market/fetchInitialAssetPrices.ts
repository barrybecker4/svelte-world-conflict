/**
 * Fetch initial BTC and gold prices for a given date from external APIs.
 * Used when creating a new game to set initialAssetPrices from real data.
 * Returns null on any failure so callers fall back to defaults.
 */

const FETCH_TIMEOUT_MS = 4000;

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

async function fetchWithTimeout(url: string): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        return await fetch(url, { signal: controller.signal });
    } finally {
        clearTimeout(timeoutId);
    }
}

async function fetchBtcPrice(date: Date): Promise<number | null> {
    const now = new Date();
    if (isSameCalendarDay(date, now)) {
        const res = await fetchWithTimeout(
            'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd'
        );
        if (!res.ok) return null;
        const data = (await res.json()) as { bitcoin?: { usd?: number } };
        const price = data?.bitcoin?.usd;
        if (typeof price !== 'number' || price < MIN_BTC_PRICE || price > MAX_BTC_PRICE) {
            return null;
        }
        return price;
    }
    const dd = String(date.getUTCDate()).padStart(2, '0');
    const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = date.getUTCFullYear();
    const dateStr = `${dd}-${mm}-${yyyy}`;
    const res = await fetchWithTimeout(
        `https://api.coingecko.com/api/v3/coins/bitcoin/history?date=${dateStr}`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { market_data?: { current_price?: { usd?: number } } };
    const price = data?.market_data?.current_price?.usd;
    if (typeof price !== 'number' || price < MIN_BTC_PRICE || price > MAX_BTC_PRICE) {
        return null;
    }
    return price;
}

interface GoldApiEntry {
    date: string;
    price: number;
    source?: string;
}

async function fetchGoldPrice(date: Date): Promise<number | null> {
    const res = await fetchWithTimeout('https://freegoldapi.com/data/latest.json');
    if (!res.ok) return null;
    const raw = await res.json();
    const arr = Array.isArray(raw) ? (raw as GoldApiEntry[]) : null;
    if (!arr || arr.length === 0) return null;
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
    if (!best || typeof best.price !== 'number') return null;
    const price = best.price;
    if (price < MIN_GOLD_PER_OZ || price > MAX_GOLD_PER_OZ) return null;
    return price;
}

export interface InitialAssetPricesResult {
    bitcoinPrice: number;
    goldPerOz: number;
}

/**
 * Fetch BTC and gold prices for the given date. Returns null on any failure.
 * Caller should fall back to default initialAssetPrices when null.
 */
export async function fetchBtcAndGoldForDate(
    date: Date
): Promise<InitialAssetPricesResult | null> {
    try {
        const [btc, gold] = await Promise.all([
            fetchBtcPrice(date),
            fetchGoldPrice(date)
        ]);
        if (btc == null || gold == null) return null;
        return { bitcoinPrice: btc, goldPerOz: gold };
    } catch {
        return null;
    }
}
