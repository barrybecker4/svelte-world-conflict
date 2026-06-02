import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { requireVerifiedHost } from '$lib/server/auth/hostAuth';

export const load: PageServerLoad = async ({ request, url, platform }) => {
    const hostAuth = await requireVerifiedHost(request, platform);
    if (!hostAuth.ok) {
        if (hostAuth.status === 503) {
            redirect(302, `/login?next=${encodeURIComponent(url.pathname)}&reason=auth-setup`);
        }
        if (hostAuth.status === 403) {
            redirect(302, '/account');
        }
        redirect(302, `/login?next=${encodeURIComponent(url.pathname)}`);
    }
    return { hostEmail: hostAuth.user.email };
};
