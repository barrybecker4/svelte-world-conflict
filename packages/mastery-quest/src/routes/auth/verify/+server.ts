import type { RequestHandler } from './$types';
import {
    buildMagicLinkCompletionHtml,
    handleVerifyMagicLink,
    normalizeVerifyRedirectLocation
} from 'multiplayer-framework/server';
import { getMqAuthConfig, getMergedServerEnv } from '#lib/server/auth/authConfig.js';

export const GET: RequestHandler = async ({ request, platform, url }) => {
    const env = await getMergedServerEnv(platform);
    const config = getMqAuthConfig(env);
    const next = url.searchParams.get('next') ?? '/';
    const result = await handleVerifyMagicLink(request, platform, config, next.startsWith('/') ? next : '/', env);

    if (result.status === 302 && result.headers?.Location) {
        const location = normalizeVerifyRedirectLocation(result.headers.Location, url.origin, config.appBaseUrl);
        const headers = new Headers({
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store'
        });
        if (result.headers['Set-Cookie']) {
            headers.set('Set-Cookie', result.headers['Set-Cookie']);
        }
        // 200 + Set-Cookie, then the browser navigates. A 302 drops the cookie on cross-site hops.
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
