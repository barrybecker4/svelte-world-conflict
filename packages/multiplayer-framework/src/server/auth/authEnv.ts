/**
 * Load auth-related config from environment
 */

import type { AuthConfig } from '../../shared';

export function parseAuthConfigFromEnv(env: Record<string, unknown>, defaults: Partial<AuthConfig>): AuthConfig {
    const allowlistRaw = env.ENTITLEMENT_ALLOWLIST_EMAILS as string | undefined;
    const allowlist = allowlistRaw
        ? allowlistRaw
              .split(',')
              .map(e => e.trim())
              .filter(Boolean)
        : defaults.entitlementAllowlistEmails;

    const requirePaid = env.REQUIRE_PAID_SUBSCRIPTION === 'true' || env.REQUIRE_PAID_SUBSCRIPTION === true;

    const cookieDomainRaw =
        (env.AUTH_COOKIE_DOMAIN as string | undefined) ?? defaults.cookieDomain ?? undefined;
    const cookieDomain = cookieDomainRaw?.trim() ? cookieDomainRaw.trim() : undefined;

    const legacyRaw =
        (env.LEGACY_AUTH_COOKIE_NAMES as string | undefined) ??
        (defaults.legacyCookieNames ? defaults.legacyCookieNames.join(',') : undefined);
    const legacyCookieNames = legacyRaw
        ? legacyRaw
              .split(',')
              .map(e => e.trim())
              .filter(Boolean)
        : undefined;

    return {
        cookieName: (env.AUTH_COOKIE_NAME as string) ?? defaults.cookieName ?? 'bb4_auth_session',
        sessionTtlSeconds: Number(env.AUTH_SESSION_TTL_SECONDS ?? defaults.sessionTtlSeconds ?? 60 * 60 * 24 * 30),
        magicLinkTtlSeconds: Number(env.AUTH_MAGIC_LINK_TTL_SECONDS ?? defaults.magicLinkTtlSeconds ?? 900),
        appBaseUrl: (env.AUTH_APP_BASE_URL as string) ?? defaults.appBaseUrl ?? 'http://localhost:5177',
        appName: (env.AUTH_APP_NAME as string) ?? defaults.appName ?? 'Game',
        requirePaidSubscription: requirePaid ?? defaults.requirePaidSubscription ?? false,
        entitlementAllowlistEmails: allowlist,
        cookieDomain,
        legacyCookieNames: legacyCookieNames?.length ? legacyCookieNames : defaults.legacyCookieNames
    };
}

export function isAuthDevBypass(env: Record<string, unknown>): boolean {
    return env.AUTH_DEV_BYPASS === 'true' || env.AUTH_DEV_BYPASS === true;
}
