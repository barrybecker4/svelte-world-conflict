import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { requireVerifiedHost } from '$lib/server/auth/hostAuth';

export const load: PageServerLoad = async ({ request, platform }) => {
    const result = await requireVerifiedHost(request, platform);
    if (!result.ok) {
        if (result.status === 401) throw redirect(303, '/login?next=/configure');
        if (result.status === 503) throw redirect(303, '/login?reason=auth-setup&next=/configure');
        throw redirect(303, '/account');
    }
    return { hostEmail: result.user.email };
};
