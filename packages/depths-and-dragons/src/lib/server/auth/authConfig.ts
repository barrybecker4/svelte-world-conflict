import { getEnv, parseAuthConfigFromEnv, type AuthKV } from 'multiplayer-framework/server';
import type { AuthConfig } from 'multiplayer-framework/shared';
import { GAME_TITLE } from '$lib/config/gameBranding';

/** Merge platform bindings (KV) with secrets from .dev.vars when running Vite + wrangler proxy. */
export async function getMergedServerEnv(
    platform: App.Platform | undefined
): Promise<Record<string, unknown>> {
    const platformEnv = (platform?.env ?? {}) as Record<string, unknown>;
    const devVars = await getEnv(undefined);
    return { ...platformEnv, ...devVars };
}

export function isHostAuthReady(kv: AuthKV | undefined, env: Record<string, unknown>): boolean {
    const secret = env.SESSION_SIGNING_SECRET as string | undefined;
    return !!(kv && secret && String(secret).length > 0);
}

export function getDepthsAuthConfig(env: Record<string, unknown>): AuthConfig {
    return parseAuthConfigFromEnv(env, {
        cookieName: 'dnd_auth_session',
        sessionTtlSeconds: 60 * 60 * 24 * 30,
        magicLinkTtlSeconds: 900,
        appBaseUrl: (env.AUTH_APP_BASE_URL as string) ?? 'http://localhost:5177',
        appName: GAME_TITLE,
        requirePaidSubscription: env.REQUIRE_PAID_SUBSCRIPTION === 'true'
    });
}

export function getAuthKv(platform: App.Platform | undefined): AuthKV | undefined {
    return platform?.env?.AUTH_KV as AuthKV | undefined;
}
