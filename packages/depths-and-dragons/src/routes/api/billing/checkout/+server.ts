import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleCheckout } from 'multiplayer-framework/server';
import { getDepthsAuthConfig } from '#lib/server/auth/authConfig.js';

export const POST: RequestHandler = async ({ request, platform }) => {
    const env = (platform?.env ?? {}) as Record<string, unknown>;
    const config = getDepthsAuthConfig(env);
    const result = await handleCheckout(request, platform, config);
    return json(result.body, { status: result.status });
};
