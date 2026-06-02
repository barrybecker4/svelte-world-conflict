import { getAuthContext } from 'multiplayer-framework/server';
import type { User } from 'multiplayer-framework/shared';
import { getAuthKv, getDepthsAuthConfig, getMergedServerEnv, isHostAuthReady } from './authConfig';

export type HostAuthResult =
    | { ok: true; user: User; isEntitled: boolean }
    | { ok: false; status: number; error: string };

/** Resolve host session from the request (do not rely on hooks alone). */
export async function requireVerifiedHost(
    request: Request,
    platform: App.Platform | undefined
): Promise<HostAuthResult> {
    const env = await getMergedServerEnv(platform);
    const kv = getAuthKv(platform);
    if (!isHostAuthReady(kv, env)) {
        return {
            ok: false,
            status: 503,
            error:
                'Host sign-in is not configured. Use npm run dev:wrangler -w depths-and-dragons on port 5177 and set SESSION_SIGNING_SECRET in .dev.vars.'
        };
    }
    const config = getDepthsAuthConfig(env);
    const ctx = await getAuthContext(request, kv, config, env);
    if (!ctx.user?.emailVerifiedAt) {
        return { ok: false, status: 401, error: 'Sign in required to host a game' };
    }
    if (!ctx.isEntitled) {
        return { ok: false, status: 403, error: 'Active subscription required to host a game' };
    }
    return { ok: true, user: ctx.user, isEntitled: ctx.isEntitled };
}
