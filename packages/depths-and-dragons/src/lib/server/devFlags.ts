import { getMergedServerEnv } from '$lib/server/auth/authConfig';

export function nearLevelUpStartFromEnv(env: Record<string, unknown>): boolean {
    if (env.DND_NEAR_LEVEL_UP_START === 'false') return false;
    return env.DND_NEAR_LEVEL_UP_START === 'true' || env.E2E_TEST_MODE === 'true';
}

/** Local dev / E2E: start PCs one XP below their next level threshold. */
export async function isNearLevelUpStartEnabled(
    platform: App.Platform | undefined
): Promise<boolean> {
    const env = await getMergedServerEnv(platform);
    if (nearLevelUpStartFromEnv(env)) return true;
    // Vite SSR and wrangler pages worker do not always expose .dev.vars on platform.env.
    return import.meta.env.DEV === true && env.DND_NEAR_LEVEL_UP_START !== 'false';
}
