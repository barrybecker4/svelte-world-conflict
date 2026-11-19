import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireVerifiedHost } from '#lib/server/auth/hostAuth.js';
import { loadHostGames } from '#lib/server/storage/GameStorage.js';

export const GET: RequestHandler = async ({ request, platform }) => {
    const hostAuth = await requireVerifiedHost(request, platform);
    if (!hostAuth.ok) {
        return json({ error: hostAuth.error }, { status: hostAuth.status });
    }

    try {
        const games = await loadHostGames(hostAuth.user.id, platform);
        return json({ games });
    } catch (err) {
        console.error('[mq] loadHostGames failed', err);
        return json({ error: 'Failed to load classrooms' }, { status: 500 });
    }
};
