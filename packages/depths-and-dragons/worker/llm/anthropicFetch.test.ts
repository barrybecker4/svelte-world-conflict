import { describe, expect, it, vi, afterEach } from 'vitest';
import { anthropicFetch, isAnthropicRateLimitError } from './anthropicFetch';

describe('anthropicFetch', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('retries on 429 then returns success', async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(new Response('', { status: 429, headers: { 'retry-after': '0' } }))
            .mockResolvedValueOnce(new Response('ok', { status: 200 }));
        vi.stubGlobal('fetch', fetchMock);

        const res = await anthropicFetch('https://api.anthropic.com/v1/messages', { method: 'POST' });
        expect(res.status).toBe(200);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('does not retry on 400', async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response('bad', { status: 400 }));
        vi.stubGlobal('fetch', fetchMock);

        const res = await anthropicFetch('https://api.anthropic.com/v1/messages', { method: 'POST' });
        expect(res.status).toBe(400);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});

describe('isAnthropicRateLimitError', () => {
    it('detects 429 messages', () => {
        expect(isAnthropicRateLimitError('Claude API error: 429')).toBe(true);
        expect(isAnthropicRateLimitError('rate limit exceeded')).toBe(true);
        expect(isAnthropicRateLimitError('Claude API error: 500')).toBe(false);
    });
});
