import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireVerifiedHost } from '#lib/server/auth/hostAuth.js';
import { deleteGame, loadGame } from '#lib/server/storage/GameStorage.js';

export const DELETE: RequestHandler = async ({ request, platform, params }) => {
    const hostAuth = await requireVerifiedHost(request, platform);
    if (!hostAuth.ok) {
        return json({ error: hostAuth.error }, { status: hostAuth.status });
    }

    const gameId = params.gameId;
    if (!gameId) {
        return json({ error: 'Missing game id' }, { status: 400 });
    }

    const game = await loadGame(gameId, platform);
    if (!game) {
        return json({ error: 'Classroom not found' }, { status: 404 });
    }
    if (game.hostUserId !== hostAuth.user.id) {
        return json({ error: 'Only the host can delete this classroom' }, { status: 403 });
    }

    await deleteGame(gameId, platform);
    return json({ ok: true });
};
