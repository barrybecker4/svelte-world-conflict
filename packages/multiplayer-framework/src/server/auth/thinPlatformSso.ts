/**
 * Thin guest-first SSO helpers for game packages (read cookie only; login on account-platform).
 */

import type { AuthConfig, User } from '../../shared';
import { parseAuthConfigFromEnv } from './authEnv';
import { absoluteReturnUrl, buildAccountPlatformLoginUrl, getAccountPlatformBaseUrl } from './accountPlatformUrl';
import { canonicalGameOrigin } from './profileReturn';

export function createThinGameAuthConfig(
    env: Record<string, unknown>,
    defaults: { appName: string; defaultAppBaseUrl: string }
): AuthConfig {
    return parseAuthConfigFromEnv(env, {
        cookieName: 'bb4_auth_session',
        sessionTtlSeconds: 60 * 60 * 24 * 30,
        magicLinkTtlSeconds: 900,
        appBaseUrl: (env.AUTH_APP_BASE_URL as string) ?? defaults.defaultAppBaseUrl,
        appName: defaults.appName,
        requirePaidSubscription: false,
        cookieDomain: (env.AUTH_COOKIE_DOMAIN as string | undefined)?.trim() || undefined
    });
}

export type PlatformSsoLayoutUser = {
    id: string;
    displayName: string | null;
    emailVerified: true;
};

export type PlatformSsoLayoutData = {
    accountPlatformUrl: string;
    signInUrl: string;
    accountProfileUrl: string;
    user: PlatformSsoLayoutUser | null;
};

export function buildPlatformSsoLayoutData(options: {
    env: Record<string, unknown>;
    user: User | null | undefined;
    origin: string;
    returnPath?: string;
}): PlatformSsoLayoutData {
    const { env, user, origin, returnPath = '/' } = options;
    const accountBase = getAccountPlatformBaseUrl(env, origin);
    const gameOrigin = canonicalGameOrigin(origin, env);
    const returnUrl = absoluteReturnUrl(gameOrigin, returnPath);
    const signInUrl = buildAccountPlatformLoginUrl(accountBase, returnUrl);
    const accountProfileUrl = `${accountBase.replace(/\/$/, '')}/profile?next=${encodeURIComponent(returnUrl)}`;

    return {
        accountPlatformUrl: accountBase,
        signInUrl,
        accountProfileUrl,
        user: user?.emailVerifiedAt
            ? {
                  id: user.id,
                  displayName: user.displayName,
                  emailVerified: true
              }
            : null
    };
}
