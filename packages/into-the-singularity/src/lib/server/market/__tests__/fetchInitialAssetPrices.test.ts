import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchBtcAndGoldForDate } from '../fetchInitialAssetPrices';

describe('fetchBtcAndGoldForDate', () => {
    let fetchMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('returns null when BTC API fails', async () => {
        fetchMock
            .mockResolvedValueOnce({ ok: false })
            .mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve([{ date: '2024-01-15', price: 2000 }])
            });
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toBeNull();
    });

    it('returns null when gold API fails', async () => {
        fetchMock
            .mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve({ bitcoin: { usd: 50000 } })
            })
            .mockResolvedValueOnce({ ok: false });
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toBeNull();
    });

    it('returns null when fetch throws', async () => {
        fetchMock.mockRejectedValue(new Error('network error'));
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toBeNull();
    });

    it('returns prices when both APIs succeed (today)', async () => {
        const today = new Date();
        const yyyy = today.getUTCFullYear();
        const mm = String(today.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(today.getUTCDate()).padStart(2, '0');
        const todayStr = `${yyyy}-${mm}-${dd}`;
        fetchMock
            .mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve({ bitcoin: { usd: 97000 } })
            })
            .mockResolvedValueOnce({
                ok: true,
                json: () =>
                    Promise.resolve([{ date: todayStr, price: 2800 }])
            });
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toEqual({ bitcoinPrice: 97000, goldPerOz: 2800 });
    });

    it('returns null when BTC price is out of bounds', async () => {
        fetchMock
            .mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve({ bitcoin: { usd: 100 } })
            })
            .mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve([{ date: '2030-01-01', price: 2600 }])
            });
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toBeNull();
    });

    it('returns null when gold price is out of bounds', async () => {
        fetchMock
            .mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve({ bitcoin: { usd: 60000 } })
            })
            .mockResolvedValueOnce({
                ok: true,
                json: () => Promise.resolve([{ date: '2030-01-01', price: 100 }])
            });
        const result = await fetchBtcAndGoldForDate(new Date());
        expect(result).toBeNull();
    });
});
