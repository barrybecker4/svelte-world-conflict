import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleUpdateNewsletterOptIn } from 'multiplayer-framework/server';
import { getAccountAuthConfig, getMergedServerEnv } from '#lib/server/auth/authConfig.js';

export const PATCH: RequestHandler = async ({ request, platform }) => {
    const env = await getMergedServerEnv(platform);
    const config = getAccountAuthConfig(env);
    const result = await handleUpdateNewsletterOptIn(request, platform, config, env);
    const headers = result.headers ? new Headers(result.headers) : undefined;
    return json(result.body, { status: result.status, headers });
};
