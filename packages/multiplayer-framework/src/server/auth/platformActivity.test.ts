import { describe, expect, it } from 'vitest';
import { AuthStorage, type AuthKV } from './AuthStorage';
import { recordPlatformPlay } from './platformActivity';
import { buildPlatformSsoLayoutData, createThinGameAuthConfig } from './thinPlatformSso';
import { derivePlatformMilestones } from '../../shared/auth/platformMilestones';
import type { User } from '../../shared';

function memoryKv(): AuthKV & { store: Map<string, string> } {
    const store = new Map<string, string>();
    return {
        store,
        async get(key) {
            return store.get(key) ?? null;
        },
        async put(key, value) {
            store.set(key, value);
        },
        async delete(key) {
            store.delete(key);
        }
    };
}

describe('platform activity', () => {
    it('increments started and completed per game', async () => {
        const kv = memoryKv();
        const storage = new AuthStorage(kv);
        await storage.incrementActivity('u1', 'galactic-conflict', 'started');
        await storage.incrementActivity('u1', 'galactic-conflict', 'completed');
        await storage.incrementActivity('u1', 'snake', 'started');

        const activity = await storage.getActivity('u1');
        expect(activity.gamesStarted).toBe(2);
        expect(activity.gamesCompleted).toBe(1);
        expect(activity.byGame['galactic-conflict']).toEqual({ started: 1, completed: 1 });
        expect(activity.byGame.snake).toEqual({ started: 1, completed: 0 });
        expect(activity.lastPlayedAt).toBeTruthy();
    });

    it('recordPlatformPlay is best-effort and ignores missing kv/user', async () => {
        expect(await recordPlatformPlay(undefined, 'u1', 'snake', 'started')).toBeNull();
        expect(await recordPlatformPlay(memoryKv(), null, 'snake', 'started')).toBeNull();
        const kv = memoryKv();
        const result = await recordPlatformPlay(kv, 'u1', 'snake', 'started');
        expect(result?.gamesStarted).toBe(1);
    });
});

describe('thinPlatformSso', () => {
    it('createThinGameAuthConfig is guest-first with bb4 cookie', () => {
        const config = createThinGameAuthConfig(
            { AUTH_COOKIE_DOMAIN: '.barrybecker4.org' },
            { appName: 'Snake', defaultAppBaseUrl: 'http://localhost:5187' }
        );
        expect(config.cookieName).toBe('bb4_auth_session');
        expect(config.requirePaidSubscription).toBe(false);
        expect(config.appName).toBe('Snake');
        expect(config.cookieDomain).toBe('.barrybecker4.org');
    });

    it('buildPlatformSsoLayoutData omits unverified users and builds URLs', () => {
        const verified: User = {
            id: 'u1',
            email: 'a@b.co',
            emailVerifiedAt: 1,
            createdAt: 1,
            displayName: 'Ada',
            newsletterOptInAt: null
        };
        const data = buildPlatformSsoLayoutData({
            env: { ACCOUNT_PLATFORM_URL: 'https://account.barrybecker4.org' },
            user: verified,
            origin: 'https://snake.barrybecker4.org'
        });
        expect(data.user).toEqual({ id: 'u1', displayName: 'Ada', emailVerified: true });
        expect(data.signInUrl).toContain('https://account.barrybecker4.org/login');
        expect(data.accountProfileUrl).toContain('/profile?next=');
        expect(data.signInUrl).toContain(encodeURIComponent('https://snake.barrybecker4.org/'));
    });

    it('buildPlatformSsoLayoutData canonicalizes pages.dev origins via AUTH_APP_BASE_URL', () => {
        const data = buildPlatformSsoLayoutData({
            env: {
                ACCOUNT_PLATFORM_URL: 'https://account.barrybecker4.org',
                AUTH_APP_BASE_URL: 'https://q-day.barrybecker4.org'
            },
            user: null,
            origin: 'https://q-day.pages.dev'
        });
        expect(data.signInUrl).toContain(encodeURIComponent('https://q-day.barrybecker4.org/'));
        expect(data.signInUrl).not.toContain('pages.dev');
        expect(data.accountProfileUrl).toContain(encodeURIComponent('https://q-day.barrybecker4.org/'));
    });
});

describe('derivePlatformMilestones', () => {
    it('unlocks thresholds from gamesCompleted', () => {
        const milestones = derivePlatformMilestones({
            gamesStarted: 10,
            gamesCompleted: 5,
            byGame: {},
            lastPlayedAt: null,
            updatedAt: 1
        });
        expect(milestones.find(m => m.id === 'first_game')?.unlocked).toBe(true);
        expect(milestones.find(m => m.id === 'games_5')?.unlocked).toBe(true);
        expect(milestones.find(m => m.id === 'games_25')?.unlocked).toBe(false);
    });
});
