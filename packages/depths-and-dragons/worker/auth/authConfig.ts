import type { AuthConfig } from '../../multiplayer-framework/src/shared/auth/types';

export function getWorkerAuthConfig(env: Record<string, unknown>): AuthConfig {
    const requirePaid = env.REQUIRE_PAID_SUBSCRIPTION === 'true';
    const allowlistRaw = env.ENTITLEMENT_ALLOWLIST_EMAILS as string | undefined;
    return {
        cookieName: (env.AUTH_COOKIE_NAME as string) ?? 'bb4_auth_session',
        legacyCookieNames: ['dnd_auth_session'],
        sessionTtlSeconds: 60 * 60 * 24 * 30,
        magicLinkTtlSeconds: 900,
        appBaseUrl: (env.AUTH_APP_BASE_URL as string) ?? 'http://localhost:5177',
        appName: 'Depths & Dragons',
        requirePaidSubscription: requirePaid,
        entitlementAllowlistEmails: allowlistRaw
            ? allowlistRaw
                  .split(',')
                  .map(e => e.trim())
                  .filter(Boolean)
            : undefined,
        cookieDomain: (env.AUTH_COOKIE_DOMAIN as string | undefined)?.trim() || undefined
    };
}
