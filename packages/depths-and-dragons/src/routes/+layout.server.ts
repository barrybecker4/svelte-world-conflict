import type { LayoutServerLoad } from './$types';
import { getAuthKv, getMergedServerEnv, isHostAuthReady } from '$lib/server/auth/authConfig';

export const load: LayoutServerLoad = async ({ locals, platform }) => {
    const env = await getMergedServerEnv(platform);
    const requirePaid = env.REQUIRE_PAID_SUBSCRIPTION === 'true';
    const hostAuthReady = isHostAuthReady(getAuthKv(platform), env);
    return {
        hostAuthReady,
        user: locals.user
            ? {
                  id: locals.user.id,
                  email: locals.user.email,
                  emailVerified: !!locals.user.emailVerifiedAt
              }
            : null,
        entitlement: locals.entitlement,
        isEntitled: locals.isEntitled,
        requirePaid
    };
};
