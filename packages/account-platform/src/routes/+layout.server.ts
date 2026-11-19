import type { LayoutServerLoad } from './$types';
import { getAuthKv, getMergedServerEnv, isAuthReady, toClientUser } from '#lib/server/auth/authConfig.js';

export const load: LayoutServerLoad = async ({ locals, platform }) => {
    const env = await getMergedServerEnv(platform);
    return {
        authReady: isAuthReady(getAuthKv(platform), env),
        user: toClientUser(locals.user)
    };
};
