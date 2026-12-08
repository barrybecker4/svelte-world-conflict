import { describe, expect, it } from 'vitest';
import type { AuthConfig, User } from 'multiplayer-framework/shared';
import type { AuthKV } from 'multiplayer-framework/server';
import { signedInLoginResponse } from './signedInLogin';

const user: User = {
    id: 'user-1',
    email: 'player@example.com',
    emailVerifiedAt: 1,
    createdAt: 1,
    displayName: null,
    newsletterOptInAt: null
};

const config: AuthConfig = {
    cookieName: 'bb4_auth_session',
    sessionTtlSeconds: 3600,
    magicLinkTtlSeconds: 900,
    appBaseUrl: 'https://account.barrybecker4.org',
    appName: 'Account',
    requirePaidSubscription: false,
    cookieDomain: '.barrybecker4.org'
};

const next = 'https://mastery-quest.barrybecker4.org/configure';

describe('signedInLoginResponse', () => {
    it('sends a verified user to the game and marks the redirect so it cannot loop', async () => {
        const response = await signedInLoginResponse({
            method: 'GET',
            path: '/login',
            cookieHeader: null,
            next,
            user,
            isDataRequest: false,
            request: new Request(`https://account.barrybecker4.org/login?next=${encodeURIComponent(next)}`),
            kv: undefined,
            config,
            signingSecret: undefined
        });
        expect(response?.status).toBe(302);
        expect(response?.headers.get('location')).toBe(next);
        expect(response?.headers.getSetCookie().some(cookie => cookie.startsWith('bb4_sso_bounce=1'))).toBe(true);
    });

    it('renders the page when the game already bounced this session back', async () => {
        const response = await signedInLoginResponse({
            method: 'GET',
            path: '/login',
            cookieHeader: 'bb4_sso_bounce=1',
            next,
            user,
            isDataRequest: false,
            request: new Request('https://account.barrybecker4.org/login'),
            kv: undefined,
            config,
            signingSecret: undefined
        });
        expect(response).toBeNull();
    });

    it('adds a one-time code when the next URL is the game', async () => {
        const store = new Map<string, string>();
        const kv: AuthKV = {
            get: async key => store.get(key) ?? null,
            put: async (key, value) => {
                store.set(key, value);
            },
            delete: async key => {
                store.delete(key);
            }
        };
        const response = await signedInLoginResponse({
            method: 'GET',
            path: '/login',
            cookieHeader: null,
            next,
            user,
            isDataRequest: false,
            request: new Request(`https://account.barrybecker4.org/login?next=${encodeURIComponent(next)}`),
            kv,
            config,
            signingSecret: 'account-secret'
        });
        const location = response?.headers.get('location') ?? '';
        expect(new URL(location).origin + new URL(location).pathname).toBe(next);
        expect(new URL(location).searchParams.get('auth_code')).toBeTruthy();
    });
});
