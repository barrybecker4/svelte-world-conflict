import { getEnv, createThinGameAuthConfig, type AuthKV } from 'multiplayer-framework/server';
import type { AuthConfig } from 'multiplayer-framework/shared';

export async function getMergedServerEnv(platform: App.Platform | undefined): Promise<Record<string, unknown>> {
    const platformEnv = (platform?.env ?? {}) as Record<string, unknown>;
    const devVars = await getEnv(undefined);
    return { ...devVars, ...platformEnv };
}

export function getConsciousCallAuthConfig(env: Record<string, unknown>): AuthConfig {
    return createThinGameAuthConfig(env, {
        appName: 'Conscious Call',
        defaultAppBaseUrl: 'http://localhost:5195'
    });
}

export function getAuthKv(platform: App.Platform | undefined): AuthKV | undefined {
    return platform?.env?.AUTH_KV as AuthKV | undefined;
}
