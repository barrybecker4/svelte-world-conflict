import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { isAbsoluteAuthRedirect, resolveAuthRedirect } from 'multiplayer-framework/server';

/** If already signed in, continue to `next` instead of showing the email form again. */
export const load: PageServerLoad = async ({ locals, url }) => {
    if (!locals.user?.emailVerifiedAt) {
        return {};
    }
    const target = resolveAuthRedirect(url.searchParams.get('next'), '/profile');
    if (isAbsoluteAuthRedirect(target)) {
        const origin = new URL(target).origin;
        throw redirect(302, target, { external: [origin] });
    }
    throw redirect(302, target);
};
