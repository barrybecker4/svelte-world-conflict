import type { LayoutServerLoad } from './$types';
import {
    absoluteReturnUrl,
    buildAccountPlatformLoginUrl,
    getAccountPlatformBaseUrl
} from 'multiplayer-framework/server';
import { getAuthKv, getMergedServerEnv, isHostAuthReady } from '#lib/server/auth/authConfig.js';

export const load: LayoutServerLoad = async ({ locals, platform, url }) => {
    const env = await getMergedServerEnv(platform);
    const requirePaid = env.REQUIRE_PAID_SUBSCRIPTION === 'true';
    const hostAuthReady = isHostAuthReady(getAuthKv(platform), env);
    const accountBase = getAccountPlatformBaseUrl(env, url.origin);
    const signInToConfigureUrl = buildAccountPlatformLoginUrl(
        accountBase,
        absoluteReturnUrl(url.origin, '/configure')
    );
    const signInAuthSetupUrl = buildAccountPlatformLoginUrl(
        accountBase,
        absoluteReturnUrl(url.origin, '/configure'),
        { reason: 'auth-setup' }
    );
    return {
        hostAuthReady,
        accountPlatformUrl: accountBase,
        signInToConfigureUrl,
        signInAuthSetupUrl,
        user: locals.user
            ? {
                  id: locals.user.id,
                  email: locals.user.email,
                  emailVerified: !!locals.user.emailVerifiedAt,
                  displayName: locals.user.displayName
              }
            : null,
        entitlement: locals.entitlement,
        isEntitled: locals.isEntitled,
        requirePaid
    };
};
