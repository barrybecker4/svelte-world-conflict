import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { isAbsoluteAuthRedirect, resolveAuthRedirect } from 'multiplayer-framework/server';
import { SSO_BOUNCE_COOKIE } from '#lib/server/auth/signedInLogin.js';

/** If already signed in, continue to `next` instead of showing the email form again. */
export const load: PageServerLoad = async ({ locals, url, cookies }) => {
    if (!locals.user?.emailVerifiedAt) {
        return {};
    }
    // The hook already tried this redirect and the game sent the browser back.
    if (cookies.get(SSO_BOUNCE_COOKIE)) {
        cookies.delete(SSO_BOUNCE_COOKIE, { path: '/' });
        return { sessionNotShared: true };
    }
    const target = resolveAuthRedirect(url.searchParams.get('next'), '/profile');
    if (isAbsoluteAuthRedirect(target)) {
        const origin = new URL(target).origin;
        throw redirect(302, target, { external: [origin] });
    }
    throw redirect(302, target);
};
