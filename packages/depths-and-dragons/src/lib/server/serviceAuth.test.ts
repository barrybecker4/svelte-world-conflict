import { describe, expect, it } from 'vitest';
import { verifyServiceAuth } from './serviceAuth';

describe('verifyServiceAuth', () => {
    it('allows all requests when secret is unset', () => {
        expect(verifyServiceAuth(new Request('http://x'), {})).toBe(true);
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
