import type { PageServerLoad } from './$types';
import { getAuthContext } from 'multiplayer-framework/server';
import { getAuthKv, getMqAuthConfig, getMergedServerEnv } from '$lib/server/auth/authConfig';

export const load: PageServerLoad = async ({ request, platform }) => {
    const kv = getAuthKv(platform);
    const env = await getMergedServerEnv(platform);
    const config = getMqAuthConfig(env);
    const ctx = await getAuthContext(request, kv, config, env);
    return {
        user: ctx.user,
        isEntitled: ctx.isEntitled
    };
};
