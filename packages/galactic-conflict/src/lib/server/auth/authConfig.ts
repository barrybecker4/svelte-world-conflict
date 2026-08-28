import { getEnv, parseAuthConfigFromEnv, type AuthKV } from 'multiplayer-framework/server';
import type { AuthConfig } from 'multiplayer-framework/shared';

export async function getMergedServerEnv(platform: App.Platform | undefined): Promise<Record<string, unknown>> {
    const platformEnv = (platform?.env ?? {}) as Record<string, unknown>;
    const devVars = await getEnv(undefined);
    return { ...devVars, ...platformEnv };
}

export function getGalacticAuthConfig(env: Record<string, unknown>): AuthConfig {
    return parseAuthConfigFromEnv(env, {
        cookieName: 'bb4_auth_session',
        sessionTtlSeconds: 60 * 60 * 24 * 30,
        magicLinkTtlSeconds: 900,
        appBaseUrl: (env.AUTH_APP_BASE_URL as string) ?? 'http://localhost:5173',
        appName: 'Galactic Conflict',
        requirePaidSubscription: false,
        cookieDomain: (env.AUTH_COOKIE_DOMAIN as string | undefined)?.trim() || undefined
    });
}

export function getAuthKv(platform: App.Platform | undefined): AuthKV | undefined {
    return platform?.env?.AUTH_KV as AuthKV | undefined;
}
