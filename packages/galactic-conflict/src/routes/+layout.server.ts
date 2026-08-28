import type { LayoutServerLoad } from './$types';
import {
    absoluteReturnUrl,
    buildAccountPlatformLoginUrl,
    getAccountPlatformBaseUrl
} from 'multiplayer-framework/server';
import { getMergedServerEnv } from '$lib/server/auth/authConfig';

export const load: LayoutServerLoad = async ({ locals, platform, url }) => {
    const env = await getMergedServerEnv(platform);
    const accountBase = getAccountPlatformBaseUrl(env, url.origin);
    const returnUrl = absoluteReturnUrl(url.origin, '/');
    const signInUrl = buildAccountPlatformLoginUrl(accountBase, returnUrl);
    const accountProfileUrl = `${accountBase.replace(/\/$/, '')}/profile?next=${encodeURIComponent(returnUrl)}`;

    return {
        accountPlatformUrl: accountBase,
        signInUrl,
        accountProfileUrl,
        user: locals.user?.emailVerifiedAt
            ? {
                  id: locals.user.id,
                  displayName: locals.user.displayName,
                  emailVerified: true
              }
            : null
    };
};
