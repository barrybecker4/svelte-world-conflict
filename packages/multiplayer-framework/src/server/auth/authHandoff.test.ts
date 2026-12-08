import { describe, expect, it } from 'vitest';
import type { AuthConfig, User } from '../../shared';
import { AuthStorage, type AuthKV } from './AuthStorage';
import { acceptGameAuthHandoff, appendAuthCode } from './authHandoff';

function memoryKv(): AuthKV & { store: Map<string, string> } {
    const store = new Map<string, string>();
    return {
        store,
        get: async key => store.get(key) ?? null,
        put: async (key, value) => {
            store.set(key, value);
        },
        delete: async key => {
            store.delete(key);
        }
    };
}

const user: User = {
    id: 'user-1',
    email: 'player@example.com',
    emailVerifiedAt: 10,
    createdAt: 1,
    displayName: 'Ada',
    newsletterOptInAt: null
};

const config: AuthConfig = {
    cookieName: 'bb4_auth_session',
    cookieDomain: '.barrybecker4.org',
    sessionTtlSeconds: 3600,
    magicLinkTtlSeconds: 900,
    appBaseUrl: 'https://mastery-quest.barrybecker4.org',
    appName: 'Mastery Quest',
    requirePaidSubscription: false
};

describe('auth handoff', () => {
    it('appends a one-time code to the game URL', () => {
        const url = appendAuthCode('https://mastery-quest.barrybecker4.org/configure', 'abc');
        expect(url).toBe('https://mastery-quest.barrybecker4.org/configure?auth_code=abc');
    });

    it('rejects a code presented to a different origin and only accepts it once', async () => {
        const kv = memoryKv();
        const storage = new AuthStorage(kv);
        await storage.saveUser(user);
        const token = await storage.createHandoff(user.id, 'https://mastery-quest.barrybecker4.org');
        expect(await storage.consumeHandoff(token, 'https://account.barrybecker4.org')).toBeNull();
        expect((await storage.consumeHandoff(token, 'https://mastery-quest.barrybecker4.org'))?.id).toBe(user.id);
        expect(await storage.consumeHandoff(token, 'https://mastery-quest.barrybecker4.org')).toBeNull();
    });

    it('stores a host-only session on the game after the account app accepts the code', async () => {
        const kv = memoryKv();
        const request = new Request('https://mastery-quest.barrybecker4.org/configure?auth_code=one-time');
        const accepted = await acceptGameAuthHandoff({
            request,
            accountBaseUrl: 'https://account.barrybecker4.org',
            kv,
            config,
            signingSecret: 'game-secret-at-least-32-characters',
            fetchImpl: async (url, init) => {
                expect(url).toBe('https://account.barrybecker4.org/api/auth/handoff');
                expect(JSON.parse(init.body)).toEqual({
                    code: 'one-time',
                    origin: 'https://mastery-quest.barrybecker4.org'
                });
                return new Response(JSON.stringify({ user, entitlement: null }), { status: 200 });
            }
        });
        expect(accepted?.location).toBe('https://mastery-quest.barrybecker4.org/configure');
        expect(accepted?.cookie.startsWith('bb4_auth_session=')).toBe(true);
        expect(accepted?.cookie.includes('Domain=')).toBe(false);
        expect(accepted?.cookie.includes('Secure')).toBe(true);
        const saved = await new AuthStorage(kv).getUser(user.id);
        expect(saved?.emailVerifiedAt).toBe(10);
    });
});
