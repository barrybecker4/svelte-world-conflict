import type { PageServerLoad } from './$types';
import {
    AuthStorage,
    derivePlatformMilestones,
    emptyPlatformActivity,
    resolveProfileReturnTo
} from 'multiplayer-framework/server';
import { getAuthKv } from '#lib/server/auth/authConfig.js';

export const load: PageServerLoad = async ({ locals, platform, url }) => {
    const user = locals.user;
    const returnTo = resolveProfileReturnTo(url.searchParams.get('next'));

    if (!user?.emailVerifiedAt) {
        return {
            activity: emptyPlatformActivity(),
            milestones: derivePlatformMilestones(emptyPlatformActivity()),
            returnTo
        };
    }

    const kv = getAuthKv(platform);
    const activity = kv ? await new AuthStorage(kv).getActivity(user.id) : emptyPlatformActivity();
    return {
        activity,
        milestones: derivePlatformMilestones(activity),
        returnTo
    };
};
