import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { appendSetCookieHeaders, handleLogout } from 'multiplayer-framework/server';
import { getAccountAuthConfig, getAuthKv, getMergedServerEnv } from '#lib/server/auth/authConfig.js';

export const POST: RequestHandler = async ({ request, platform }) => {
    const env = await getMergedServerEnv(platform);
    const config = getAccountAuthConfig(env);
    const result = await handleLogout(request, getAuthKv(platform), config, env);
    const headers = new Headers();
    appendSetCookieHeaders(headers, result);
    return json(result.body, { status: result.status, headers });
};
