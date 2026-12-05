import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import {
    absoluteReturnUrl,
    accountPlatformRedirectOpts,
    buildAccountPlatformLoginUrl,
    getAccountPlatformBaseUrl
} from 'multiplayer-framework/server';
import { requireVerifiedHost } from '#lib/server/auth/hostAuth.js';
import { getMergedServerEnv } from '#lib/server/auth/authConfig.js';

export const load: PageServerLoad = async ({ request, platform, url }) => {
    const result = await requireVerifiedHost(request, platform);
    if (!result.ok) {
        const env = await getMergedServerEnv(platform);
        const accountBase = getAccountPlatformBaseUrl(env, url.origin);
        const next = absoluteReturnUrl(url.origin, '/configure');
        const external = accountPlatformRedirectOpts(accountBase);
        if (result.status === 401) {
            throw redirect(303, buildAccountPlatformLoginUrl(accountBase, next), external);
        }
        if (result.status === 503) {
            throw redirect(
                303,
                buildAccountPlatformLoginUrl(accountBase, next, { reason: 'auth-setup' }),
                external
            );
        }
        throw redirect(303, '/account');
    }
    return { hostEmail: result.user.email };
};
