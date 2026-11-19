import type { LayoutServerLoad } from './$types';
import { buildPlatformSsoLayoutData } from 'multiplayer-framework/server';
import { getMergedServerEnv } from '#lib/server/auth/authConfig.js';

export const load: LayoutServerLoad = async ({ locals, platform, url }) => {
    const env = await getMergedServerEnv(platform);
    return buildPlatformSsoLayoutData({
        env,
        user: locals.user,
        origin: url.origin
    });
};
