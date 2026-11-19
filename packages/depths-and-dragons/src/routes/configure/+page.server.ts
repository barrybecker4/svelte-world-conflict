import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import {
    absoluteReturnUrl,
    buildAccountPlatformLoginUrl,
    getAccountPlatformBaseUrl
} from 'multiplayer-framework/server';
import { requireVerifiedHost } from '#lib/server/auth/hostAuth.js';
import { getMergedServerEnv } from '#lib/server/auth/authConfig.js';

export const load: PageServerLoad = async ({ request, url, platform }) => {
    const hostAuth = await requireVerifiedHost(request, platform);
    if (!hostAuth.ok) {
        const env = await getMergedServerEnv(platform);
        const accountBase = getAccountPlatformBaseUrl(env, url.origin);
        const next = absoluteReturnUrl(url.origin, url.pathname);
        if (hostAuth.status === 503) {
            redirect(302, buildAccountPlatformLoginUrl(accountBase, next, { reason: 'auth-setup' }));
        }
        if (hostAuth.status === 403) {
            redirect(302, '/account');
        }
        redirect(302, buildAccountPlatformLoginUrl(accountBase, next));
    }
    return { hostEmail: hostAuth.user.email };
};
