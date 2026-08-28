import { describe, it, expect, vi, beforeEach } from 'vitest';
import { requireVerifiedHost } from './hostAuth';

vi.mock('multiplayer-framework/server', () => ({
    getAuthContext: vi.fn()
}));

vi.mock('./authConfig', () => ({
    getMergedServerEnv: vi.fn(async () => ({ SESSION_SIGNING_SECRET: 'test-secret' })),
    getAuthKv: vi.fn(() => ({})),
    isHostAuthReady: vi.fn(() => true),
    getDepthsAuthConfig: vi.fn(() => ({
        cookieName: 'bb4_auth_session',
        legacyCookieNames: ['dnd_auth_session'],
        sessionTtlSeconds: 3600,
        magicLinkTtlSeconds: 900,
        appBaseUrl: 'http://localhost:5177',
        appName: 'Test',
        requirePaidSubscription: false
    }))
}));

import { getAuthContext } from 'multiplayer-framework/server';
import * as authConfig from './authConfig';

describe('requireVerifiedHost', () => {
    beforeEach(() => {
        vi.mocked(getAuthContext).mockReset();
    });

    it('rejects unauthenticated requests', async () => {
        vi.mocked(getAuthContext).mockResolvedValue({
            user: null,
            entitlement: null,
            isEntitled: false
        });
        const result = await requireVerifiedHost(new Request('http://localhost'), undefined);
        expect(result).toEqual({
            ok: false,
            status: 401,
            error: 'Sign in required to host a game'
        });
    });

    it('returns 503 when auth is not configured', async () => {
        vi.mocked(authConfig.isHostAuthReady).mockReturnValueOnce(false);
        const result = await requireVerifiedHost(new Request('http://localhost'), undefined);
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.status).toBe(503);
            expect(result.error).toContain('Host sign-in is not configured');
        }
    });

    it('returns 403 when host is not entitled', async () => {
        vi.mocked(getAuthContext).mockResolvedValue({
            user: {
                id: 'u1',
                email: 'host@test.com',
                emailVerifiedAt: Date.now(),
                createdAt: Date.now(),
                displayName: null,
                newsletterOptInAt: null
            },
            entitlement: null,
            isEntitled: false
        });
        const result = await requireVerifiedHost(new Request('http://localhost'), undefined);
        expect(result).toEqual({
            ok: false,
            status: 403,
            error: 'Active subscription required to host a game'
        });
    });

    it('accepts verified entitled hosts', async () => {
        vi.mocked(getAuthContext).mockResolvedValue({
            user: {
                id: 'u1',
                email: 'host@test.com',
                emailVerifiedAt: Date.now(),
                createdAt: Date.now(),
                displayName: null,
                newsletterOptInAt: null
            },
            entitlement: null,
            isEntitled: true
        });
        const result = await requireVerifiedHost(new Request('http://localhost'), undefined);
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.user.email).toBe('host@test.com');
        }
    });
});
