import { describe, expect, it } from 'vitest';
import type { AuthConfig } from '../../shared/auth/types';
import { buildClearSessionCookie, buildSessionCookie } from './sessionHandler';

const baseConfig: AuthConfig = {
    cookieName: 'bb4_auth_session',
    sessionTtlSeconds: 3600,
    magicLinkTtlSeconds: 900,
    appBaseUrl: 'https://account.barrybecker4.org',
    appName: 'Account',
    requirePaidSubscription: false
};

describe('buildSessionCookie', () => {
    it('omits Domain when cookieDomain is unset', () => {
        const cookie = buildSessionCookie('sid', 'sig', baseConfig, 3600);
        expect(cookie).toContain('bb4_auth_session=');
        expect(cookie).toContain('Secure');
        expect(cookie).not.toContain('Domain=');
    });

    it('sets Secure on an https production request even when appBaseUrl is still localhost', () => {
        const cookie = buildSessionCookie(
            'sid',
            'sig',
            { ...baseConfig, appBaseUrl: 'http://localhost:5178' },
            3600,
            new Request('https://mastery-quest.barrybecker4.org/auth/verify')
        );
        expect(cookie).toContain('Secure');
        expect(cookie).not.toContain('Domain=');
    });

    it('omits Secure for http localhost even when appBaseUrl is https', () => {
        const cookie = buildSessionCookie(
            'sid',
            'sig',
            baseConfig,
            3600,
            new Request('http://localhost:5178/auth/verify')
        );
        expect(cookie).not.toContain('Secure');
    });

    it('includes Domain when cookieDomain is set', () => {
        const cookie = buildSessionCookie('sid', 'sig', { ...baseConfig, cookieDomain: '.barrybecker4.org' }, 3600);
        expect(cookie).toContain('Domain=.barrybecker4.org');
    });

    it('clear cookie includes the same Domain', () => {
        const cookie = buildClearSessionCookie({
            ...baseConfig,
            cookieDomain: '.barrybecker4.org'
        });
        expect(cookie).toContain('Max-Age=0');
        expect(cookie).toContain('Domain=.barrybecker4.org');
    });
});
