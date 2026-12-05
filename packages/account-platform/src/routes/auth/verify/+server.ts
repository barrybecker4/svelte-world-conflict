import type { RequestHandler } from './$types';
import {
    buildMagicLinkCompletionHtml,
    escapeHtml,
    handleVerifyMagicLink,
    normalizeVerifyRedirectLocation
} from 'multiplayer-framework/server';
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
        const headers = new Headers({
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store'
        });
        if (result.headers['Set-Cookie']) {
            headers.set('Set-Cookie', result.headers['Set-Cookie']);
        }
        // 200 + Set-Cookie on account origin, then client navigates to game (SSO cookie Domain).
        return new Response(buildMagicLinkCompletionHtml(location), { status: 200, headers });
    }

    const errorMessage =
        typeof result.body === 'object' &&
        result.body &&
        'error' in result.body &&
        typeof (result.body as { error?: unknown }).error === 'string'
            ? (result.body as { error: string }).error
            : 'Sign-in link failed';
    const loginHref = `/login?next=${encodeURIComponent(url.searchParams.get('next') ?? '/profile')}`;
    const errorHtml = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/><title>Sign-in failed</title></head>
<body>
<p>${escapeHtml(errorMessage)}</p>
<p><a href="${escapeHtml(loginHref)}">Request a new sign-in link</a></p>
</body></html>`;
    return new Response(errorHtml, {
        status: result.status >= 400 ? result.status : 400,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    });
};
