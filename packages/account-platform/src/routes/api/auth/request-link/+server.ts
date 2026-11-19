import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleRequestMagicLink } from 'multiplayer-framework/server';
import { getAccountAuthConfig, getMergedServerEnv } from '#lib/server/auth/authConfig.js';

export const POST: RequestHandler = async ({ request, platform }) => {
    const env = await getMergedServerEnv(platform);
    const config = getAccountAuthConfig(env);
    const result = await handleRequestMagicLink(request, platform, config, env);
    const headers = result.headers ? new Headers(result.headers) : undefined;
    return json(result.body, { status: result.status, headers });
};
