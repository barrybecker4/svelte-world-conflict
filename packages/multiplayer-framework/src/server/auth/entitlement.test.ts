import { describe, it, expect } from 'vitest';
import { isEntitlementActive } from './entitlement';
import type { AuthConfig, Entitlement, User } from '../../shared/auth/types';

const baseConfig: AuthConfig = {
    cookieName: 'auth_session',
    sessionTtlSeconds: 3600,
    magicLinkTtlSeconds: 900,
    appBaseUrl: 'http://localhost:5177',
    appName: 'Test',
    requirePaidSubscription: false
};

const verifiedUser: User = {
    id: 'u1',
    email: 'a@b.com',
    emailVerifiedAt: Date.now(),
    createdAt: Date.now(),
    displayName: null,
    newsletterOptInAt: null
};

describe('isEntitlementActive', () => {
    it('returns false without user', () => {
        expect(isEntitlementActive(null, null, baseConfig)).toBe(false);
    });

    it('returns false without verified email', () => {
        const user: User = { ...verifiedUser, emailVerifiedAt: null };
        expect(isEntitlementActive(user, null, baseConfig)).toBe(false);
    });

    it('returns true for verified email when paid not required', () => {
        expect(isEntitlementActive(verifiedUser, null, baseConfig)).toBe(true);
    });

    it('allowlist still requires verified email', () => {
        const config: AuthConfig = {
            ...baseConfig,
            entitlementAllowlistEmails: ['vip@test.com']
        };
        const unverified: User = { ...verifiedUser, email: 'vip@test.com', emailVerifiedAt: null };
        expect(isEntitlementActive(unverified, null, config)).toBe(false);
        expect(isEntitlementActive({ ...unverified, emailVerifiedAt: Date.now() }, null, config)).toBe(true);
    });

    it('requires paid entitlement when configured', () => {
        const config: AuthConfig = { ...baseConfig, requirePaidSubscription: true };
        expect(isEntitlementActive(verifiedUser, null, config)).toBe(false);

        const lifetime: Entitlement = { status: 'active', plan: 'lifetime' };
        expect(isEntitlementActive(verifiedUser, lifetime, config)).toBe(true);

        const canceled: Entitlement = { status: 'canceled', plan: 'monthly' };
        expect(isEntitlementActive(verifiedUser, canceled, config)).toBe(false);
    });
});
