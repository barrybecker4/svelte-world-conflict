import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getAuthContext } from 'multiplayer-framework/server';
import {
    getAuthKv,
    getMergedServerEnv,
    getSudokuRaceAuthConfig
} from '#lib/server/auth/authConfig.js';

/**
 * Safe SSO diagnostics (no secret values, no email).
 * Open while signed in: /api/auth/sso-status
 */
export const GET: RequestHandler = async ({ request, platform, locals }) => {
    const kv = getAuthKv(platform);
    const env = await getMergedServerEnv(platform);
    const secret = env.SESSION_SIGNING_SECRET;
    const hasSigningSecret = typeof secret === 'string' && secret.length > 0;
    const cookieHeader = request.headers.get('cookie') ?? '';
    const hasBb4Cookie = /(?:^|;\s*)bb4_auth_session=/.test(cookieHeader);
    const config = getSudokuRaceAuthConfig(env);
    const ctx = await getAuthContext(request, kv, config, env);

    return json({
        hasAuthKv: !!kv,
        hasSigningSecret,
        hasBb4Cookie,
        sessionResolved: !!ctx.user,
        emailVerified: !!ctx.user?.emailVerifiedAt,
        layoutUserPresent: !!locals.user?.emailVerifiedAt,
        displayNameSet: !!(ctx.user?.displayName && ctx.user.displayName.trim())
    });
};
