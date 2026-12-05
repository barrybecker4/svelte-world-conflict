import type { RequestHandler } from './$types';
import {
    buildMagicLinkCompletionHtml,
    handleVerifyMagicLink,
    normalizeVerifyRedirectLocation
} from 'multiplayer-framework/server';
import { getDepthsAuthConfig, getMergedServerEnv } from '#lib/server/auth/authConfig.js';

export const GET: RequestHandler = async ({ request, platform, url }) => {
    const env = await getMergedServerEnv(platform);
    const config = getDepthsAuthConfig(env);
    const next = url.searchParams.get('next') ?? '/';
    const result = await handleVerifyMagicLink(request, platform, config, next.startsWith('/') ? next : '/', env);

    if (result.status === 302 && result.headers?.Location) {
        const location = normalizeVerifyRedirectLocation(
            result.headers.Location,
            url.origin,
            config.appBaseUrl
        );
        const headers = new Headers({
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store'
        });
        if (result.headers['Set-Cookie']) {
            headers.set('Set-Cookie', result.headers['Set-Cookie']);
        }
        return new Response(buildMagicLinkCompletionHtml(location), { status: 200, headers });
    }

    return new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: {
            'Content-Type': 'application/json',
            ...(result.headers ?? {})
        }
    });
};
