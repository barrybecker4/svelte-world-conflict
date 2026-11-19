import type { RequestHandler } from './$types';
import { handleVerifyMagicLink, normalizeVerifyRedirectLocation } from 'multiplayer-framework/server';
import { getAccountAuthConfig, getMergedServerEnv } from '#lib/server/auth/authConfig.js';

export const GET: RequestHandler = async ({ request, platform, url }) => {
    const env = await getMergedServerEnv(platform);
    const config = getAccountAuthConfig(env);
    // `next` query param is resolved inside handleVerifyMagicLink (relative or allowlisted absolute).
    const result = await handleVerifyMagicLink(request, platform, config, '/profile', env);

    if (result.status === 302 && result.headers?.Location) {
        const location = normalizeVerifyRedirectLocation(
            result.headers.Location,
            url.origin,
            config.appBaseUrl
        );
        const headers = new Headers({ Location: location });
        if (result.headers['Set-Cookie']) {
            headers.set('Set-Cookie', result.headers['Set-Cookie']);
        }
        return new Response(null, { status: 302, headers });
    }

    return new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: {
            'Content-Type': 'application/json',
            ...(result.headers ?? {})
        }
    });
};
