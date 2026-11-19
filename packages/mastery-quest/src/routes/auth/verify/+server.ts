import type { RequestHandler } from './$types';
import { handleVerifyMagicLink, normalizeVerifyRedirectLocation } from 'multiplayer-framework/server';
import { getMqAuthConfig, getMergedServerEnv } from '#lib/server/auth/authConfig.js';

export const GET: RequestHandler = async ({ request, platform, url }) => {
    const env = await getMergedServerEnv(platform);
    const config = getMqAuthConfig(env);
    const next = url.searchParams.get('next') ?? '/';
    const result = await handleVerifyMagicLink(request, platform, config, next.startsWith('/') ? next : '/', env);

    if (result.status === 302 && result.headers?.Location) {
        const path = normalizeVerifyRedirectLocation(result.headers.Location, url.origin, config.appBaseUrl);
        const headers = new Headers({ Location: path });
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
