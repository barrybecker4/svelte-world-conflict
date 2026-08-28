import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleLogout } from 'multiplayer-framework/server';
import { getAccountAuthConfig, getAuthKv, getMergedServerEnv } from '$lib/server/auth/authConfig';

export const POST: RequestHandler = async ({ request, platform }) => {
    const env = await getMergedServerEnv(platform);
    const config = getAccountAuthConfig(env);
    const result = await handleLogout(request, getAuthKv(platform), config, env);
    const headers = result.headers ? new Headers(result.headers) : undefined;
    return json(result.body, { status: result.status, headers });
};
