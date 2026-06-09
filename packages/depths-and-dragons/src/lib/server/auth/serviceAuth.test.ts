import { describe, expect, it, vi, afterEach } from 'vitest';
import { verifyServiceAuth } from './serviceAuth';
import * as runtimeUtils from '../runtimeUtils';

describe('verifyServiceAuth', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('allows all requests when secret is unset in local dev', () => {
        vi.spyOn(runtimeUtils, 'isLocalNodeDev').mockReturnValue(true);
        expect(verifyServiceAuth(new Request('http://x'), {})).toBe(true);
    });

    it('rejects when secret is unset outside local dev', () => {
        vi.spyOn(runtimeUtils, 'isLocalNodeDev').mockReturnValue(false);
        expect(verifyServiceAuth(new Request('http://x'), {})).toBe(false);
    });

    it('rejects wrong header when secret is set', () => {
        const req = new Request('http://x', { headers: { 'X-Service-Auth': 'wrong' } });
        expect(verifyServiceAuth(req, { SERVICE_AUTH_SECRET: 'secret' })).toBe(false);
    });

    it('accepts matching header', () => {
        const req = new Request('http://x', { headers: { 'X-Service-Auth': 'secret' } });
        expect(verifyServiceAuth(req, { SERVICE_AUTH_SECRET: 'secret' })).toBe(true);
    });
});
