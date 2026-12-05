import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import {
    absoluteReturnUrl,
    accountPlatformRedirectOpts,
    buildAccountPlatformLoginUrl,
    getAccountPlatformBaseUrl
} from 'multiplayer-framework/server';
import { getMergedServerEnv } from '#lib/server/auth/authConfig.js';

/** Host sign-in is owned by account.barrybecker4.org (SSO). Keep /login as a redirect. */
export const load: PageServerLoad = async ({ url, platform }) => {
    const env = await getMergedServerEnv(platform);
    const accountBase = getAccountPlatformBaseUrl(env, url.origin);
    const nextParam = url.searchParams.get('next');
    const next = absoluteReturnUrl(url.origin, nextParam, '/');
    const reason = url.searchParams.get('reason');
    throw redirect(
        302,
        buildAccountPlatformLoginUrl(accountBase, next, { reason }),
        accountPlatformRedirectOpts(accountBase)
    );
};
