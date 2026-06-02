import type { RequestHandler } from './$types';
import { handleVerifyMagicLink } from 'multiplayer-framework/server';
import { getDepthsAuthConfig, getMergedServerEnv } from '$lib/server/auth/authConfig';

export const GET: RequestHandler = async ({ request, platform, url }) => {
    const env = await getMergedServerEnv(platform);
    const config = getDepthsAuthConfig(env);
    const next = url.searchParams.get('next') ?? '/';
    const result = await handleVerifyMagicLink(
        request,
        platform,
        config,
        next.startsWith('/') ? next : '/',
        env
    );

    if (result.status === 302 && result.headers?.Location) {
        let path = result.headers.Location;
        try {
            const loc = new URL(path, url.origin);
            if (loc.origin === url.origin) {
                path = loc.pathname + loc.search;
            }
        } catch {
            if (path.startsWith(config.appBaseUrl)) {
                path = path.slice(config.appBaseUrl.length) || '/';
            }
        }
        const headers = new Headers();
        headers.set('Location', path);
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
