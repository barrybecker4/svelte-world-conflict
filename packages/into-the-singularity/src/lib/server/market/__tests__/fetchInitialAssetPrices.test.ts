import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchBtcAndGoldForDate } from '../fetchInitialAssetPrices';

function todayUtcYmd(): string {
    const today = new Date();
    const yyyy = today.getUTCFullYear();
    const mm = String(today.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(today.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function jsonResponse(body: unknown, ok = true): { ok: boolean; json: () => Promise<unknown> } {
    return { ok, json: () => Promise.resolve(body) };
}

describe('fetchBtcAndGoldForDate', () => {
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('returns gold-only partial when BTC APIs fail', async () => {
        // Parallel: CoinGecko + gold, then Coinbase after CoinGecko fails
        fetchMock
            .mockResolvedValueOnce({ ok: false })
            .mockResolvedValueOnce(jsonResponse([{ date: '2024-01-15', price: 2000 }]))
            .mockResolvedValueOnce({ ok: false });
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toEqual({ goldPerOz: 2000 });
    });

    it('returns BTC-only partial when gold API fails', async () => {
        fetchMock
            .mockResolvedValueOnce(jsonResponse({ bitcoin: { usd: 50000 } }))
            .mockResolvedValueOnce({ ok: false });
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toEqual({ bitcoinPrice: 50000 });
    });

    it('returns null when both fetches fail', async () => {
        fetchMock.mockRejectedValue(new Error('network error'));
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toBeNull();
    });

    it('returns prices when both APIs succeed (today)', async () => {
        const todayStr = todayUtcYmd();
        fetchMock
            .mockResolvedValueOnce(jsonResponse({ bitcoin: { usd: 97000 } }))
            .mockResolvedValueOnce(jsonResponse([{ date: todayStr, price: 2800 }]));
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toEqual({ bitcoinPrice: 97000, goldPerOz: 2800 });
    });

    it('falls back to Coinbase when CoinGecko spot fails', async () => {
        const todayStr = todayUtcYmd();
        fetchMock
            .mockResolvedValueOnce({ ok: false })
            .mockResolvedValueOnce(jsonResponse([{ date: todayStr, price: 5050 }]))
            .mockResolvedValueOnce(jsonResponse({ data: { amount: '47653.12' } }));
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toEqual({ bitcoinPrice: 47653.12, goldPerOz: 5050 });
        expect(fetchMock).toHaveBeenCalledWith(
            'https://api.coinbase.com/v2/prices/BTC-USD/spot',
            expect.objectContaining({
                headers: expect.objectContaining({ 'User-Agent': expect.any(String) })
            })
        );
    });

    it('returns gold-only when BTC prices are out of bounds on all providers', async () => {
        const todayStr = todayUtcYmd();
        fetchMock
            .mockResolvedValueOnce(jsonResponse({ bitcoin: { usd: 100 } }))
            .mockResolvedValueOnce(jsonResponse([{ date: todayStr, price: 2600 }]))
            .mockResolvedValueOnce(jsonResponse({ data: { amount: '50' } }));
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toEqual({ goldPerOz: 2600 });
    });

    it('returns BTC-only when gold price is out of bounds', async () => {
        const todayStr = todayUtcYmd();
        fetchMock
            .mockResolvedValueOnce(jsonResponse({ bitcoin: { usd: 60000 } }))
            .mockResolvedValueOnce(jsonResponse([{ date: todayStr, price: 100 }]));
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toEqual({ bitcoinPrice: 60000 });
    });
});
