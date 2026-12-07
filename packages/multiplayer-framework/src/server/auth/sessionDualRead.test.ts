import { describe, expect, it, vi } from 'vitest';
import type { AuthConfig } from '../../shared/auth/types';
import {
    buildClearSessionCookies,
    buildSessionCookie,
    parseSessionFromRequest,
    sharedSessionCookies
} from './sessionHandler';
import { signValue } from './crypto';

const baseConfig: AuthConfig = {
    cookieName: 'bb4_auth_session',
    sessionTtlSeconds: 3600,
    magicLinkTtlSeconds: 900,
    appBaseUrl: 'https://account.barrybecker4.org',
    appName: 'Account',
    requirePaidSubscription: false,
    legacyCookieNames: ['dnd_auth_session']
};

describe('buildClearSessionCookies', () => {
    it('clears primary and legacy names with and without Domain', () => {
        const cookies = buildClearSessionCookies({
            ...baseConfig,
            cookieDomain: '.barrybecker4.org'
        });
        expect(
            cookies.some(c => c.startsWith('bb4_auth_session=') && c.includes('Domain=') && c.includes('Secure'))
        ).toBe(true);
        expect(
            cookies.some(c => c.startsWith('bb4_auth_session=') && c.includes('Domain=') && !c.includes('Secure'))
        ).toBe(true);
        expect(
            cookies.some(c => c.startsWith('bb4_auth_session=') && !c.includes('Domain=') && c.includes('Secure'))
        ).toBe(true);
        expect(
            cookies.some(c => c.startsWith('bb4_auth_session=') && !c.includes('Domain=') && !c.includes('Secure'))
        ).toBe(true);
        expect(cookies.some(c => c.startsWith('dnd_auth_session='))).toBe(true);
    });
});

describe('parseSessionFromRequest dual-read', () => {
    it('accepts a legacy cookie when primary is missing', async () => {
        const secret = 'test-signing-secret-at-least-32-chars!!';
        const sessionId = 'sess-legacy-1';
        const signature = await signValue(sessionId, secret);
        const kv = {
            get: vi.fn(async (key: string) => {
                if (key === `auth:session:${sessionId}`) {
                    return JSON.stringify({ userId: 'user-1', expiresAt: Date.now() + 60_000 });
                }
                return null;
            }),
            put: vi.fn(),
            delete: vi.fn()
        };
        const request = new Request('https://depths-and-dragons.barrybecker4.org/', {
            headers: {
                Cookie: `dnd_auth_session=${encodeURIComponent(`${sessionId}.${signature}`)}`
            }
        });
        const parsed = await parseSessionFromRequest(request, kv, baseConfig, secret);
        expect(parsed).toEqual({ sessionId, userId: 'user-1' });
    });

    it('prefers the primary cookie name when both are present', async () => {
        const secret = 'test-signing-secret-at-least-32-chars!!';
        const primaryId = 'sess-primary';
        const legacyId = 'sess-legacy';
        const primarySig = await signValue(primaryId, secret);
        const legacySig = await signValue(legacyId, secret);
        const kv = {
            get: vi.fn(async (key: string) => {
                if (key === `auth:session:${primaryId}`) {
                    return JSON.stringify({ userId: 'user-primary', expiresAt: Date.now() + 60_000 });
                }
                if (key === `auth:session:${legacyId}`) {
                    return JSON.stringify({ userId: 'user-legacy', expiresAt: Date.now() + 60_000 });
                }
                return null;
            }),
            put: vi.fn(),
            delete: vi.fn()
        };
        const request = new Request('https://example.org/', {
            headers: {
                Cookie: [
                    `dnd_auth_session=${encodeURIComponent(`${legacyId}.${legacySig}`)}`,
                    `bb4_auth_session=${encodeURIComponent(`${primaryId}.${primarySig}`)}`
                ].join('; ')
            }
        });
        const parsed = await parseSessionFromRequest(request, kv, baseConfig, secret);
        expect(parsed?.userId).toBe('user-primary');
    });

    it('uses a later valid cookie when an earlier same-name cookie does not verify', async () => {
        // Host-only bb4_auth_session (old Mastery Quest login) is sent together with
        // the Domain=.barrybecker4.org SSO cookie. Depths never issued that host-only
        // name, so only Mastery Quest looped: /configure rejected the first cookie and
        // account login, which only saw the domain cookie, redirected back.
        const secret = 'test-signing-secret-at-least-32-chars!!';
        const staleId = 'sess-stale-host-only';
        const ssoId = 'sess-sso-domain';
        const ssoSig = await signValue(ssoId, secret);
        const kv = {
            get: vi.fn(async (key: string) => {
                if (key === `auth:session:${ssoId}`) {
                    return JSON.stringify({ userId: 'user-sso', expiresAt: Date.now() + 60_000 });
                }
                return null;
            }),
            put: vi.fn(),
            delete: vi.fn()
        };
        const request = new Request('https://mastery-quest.barrybecker4.org/configure', {
            headers: {
                Cookie: [
                    `bb4_auth_session=${encodeURIComponent(`${staleId}.not-a-valid-signature`)}`,
                    `bb4_auth_session=${encodeURIComponent(`${ssoId}.${ssoSig}`)}`
                ].join('; ')
            }
        });
        const parsed = await parseSessionFromRequest(request, kv, baseConfig, secret);
        expect(parsed).toEqual({ sessionId: ssoId, userId: 'user-sso' });
    });
});

describe('sharedSessionCookies', () => {
    it('reissues the session on the parent domain and clears the host-only cookie', async () => {
        const secret = 'test-signing-secret-at-least-32-chars!!';
        const sessionId = 'sess-host-only';
        const signature = await signValue(sessionId, secret);
        const kv = {
            get: vi.fn(async (key: string) => {
                if (key === `auth:session:${sessionId}`) {
                    return JSON.stringify({ userId: 'user-1', expiresAt: Date.now() + 60_000 });
                }
                return null;
            }),
            put: vi.fn(),
            delete: vi.fn()
        };
        const request = new Request('https://account.barrybecker4.org/login', {
            headers: {
                Cookie: `bb4_auth_session=${encodeURIComponent(`${sessionId}.${signature}`)}`
            }
        });
        const cookies = await sharedSessionCookies(
            request,
            kv,
            { ...baseConfig, cookieDomain: '.barrybecker4.org' },
            secret
        );
        expect(cookies.some(c => c.includes('Domain=.barrybecker4.org') && c.includes('Secure'))).toBe(true);
        expect(cookies.some(c => c.includes('Max-Age=0') && !c.includes('Domain='))).toBe(true);
    });

    it('does nothing when no parent domain is configured', async () => {
        const request = new Request('http://localhost:5191/login');
        const cookies = await sharedSessionCookies(
            request,
            { get: vi.fn(), put: vi.fn(), delete: vi.fn() },
            baseConfig,
            'secret'
        );
        expect(cookies).toEqual([]);
    });
});

describe('buildSessionCookie SSO', () => {
    it('writes the platform cookie name', () => {
        const cookie = buildSessionCookie('sid', 'sig', baseConfig, 3600);
        expect(cookie.startsWith('bb4_auth_session=')).toBe(true);
    });
});
