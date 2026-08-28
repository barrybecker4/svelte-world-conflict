import { getEnv, parseAuthConfigFromEnv, type AuthKV } from 'multiplayer-framework/server';
import type { AuthConfig } from 'multiplayer-framework/shared';

export async function getMergedServerEnv(platform: App.Platform | undefined): Promise<Record<string, unknown>> {
    const platformEnv = (platform?.env ?? {}) as Record<string, unknown>;
    const devVars = await getEnv(undefined);
    // Platform/runtime bindings and secrets win over local .dev.vars.
    return { ...devVars, ...platformEnv };
}

export function isAuthReady(kv: AuthKV | undefined, env: Record<string, unknown>): boolean {
    const secret = env.SESSION_SIGNING_SECRET as string | undefined;
    return !!(kv && secret && String(secret).length > 0);
}

export function getAccountAuthConfig(env: Record<string, unknown>): AuthConfig {
    return parseAuthConfigFromEnv(env, {
        cookieName: 'bb4_auth_session',
        sessionTtlSeconds: 60 * 60 * 24 * 30,
        magicLinkTtlSeconds: 900,
        appBaseUrl: (env.AUTH_APP_BASE_URL as string) ?? 'http://localhost:5191',
        appName: 'Multiplayer Games',
        requirePaidSubscription: false,
        // Production: set AUTH_COOKIE_DOMAIN=.barrybecker4.org — omit locally so cookies stay host-only.
        cookieDomain: (env.AUTH_COOKIE_DOMAIN as string | undefined)?.trim() || undefined
    });
}

export function getAuthKv(platform: App.Platform | undefined): AuthKV | undefined {
    return platform?.env?.AUTH_KV as AuthKV | undefined;
}

export function toClientUser(user: import('multiplayer-framework/shared').User | null) {
    if (!user) return null;
    return {
        id: user.id,
        email: user.email,
        emailVerified: !!user.emailVerifiedAt,
        displayName: user.displayName,
        newsletterOptIn: !!user.newsletterOptInAt
    };
}
