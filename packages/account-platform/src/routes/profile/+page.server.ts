import type { PageServerLoad } from './$types';
import {
    AuthStorage,
    derivePlatformMilestones,
    emptyPlatformActivity
} from 'multiplayer-framework/server';
import { getAuthKv } from '#lib/server/auth/authConfig.js';

export const load: PageServerLoad = async ({ locals, platform }) => {
    const user = locals.user;
    if (!user?.emailVerifiedAt) {
        return {
            activity: emptyPlatformActivity(),
            milestones: derivePlatformMilestones(emptyPlatformActivity())
        };
    }

    const kv = getAuthKv(platform);
    const activity = kv ? await new AuthStorage(kv).getActivity(user.id) : emptyPlatformActivity();
    return {
        activity,
        milestones: derivePlatformMilestones(activity)
    };
};
