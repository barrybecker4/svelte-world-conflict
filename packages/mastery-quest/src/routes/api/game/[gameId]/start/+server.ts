import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireVerifiedHost } from '$lib/server/auth/hostAuth';
import { loadGame, saveGame } from '$lib/server/storage/GameStorage';
import { activateGame } from '@mastery-quest/game-core/gameRecord';
import { notifySessionWorker } from '$lib/server/notify';

export const POST: RequestHandler = async ({ params, request, platform }) => {
    const hostAuth = await requireVerifiedHost(request, platform);
    if (!hostAuth.ok) return json({ error: hostAuth.error }, { status: hostAuth.status });

    const { gameId } = params;
    const game = await loadGame(gameId, platform);
    if (!game) return json({ error: 'Game not found' }, { status: 404 });
    if (game.hostUserId !== hostAuth.user.id) {
        return json({ error: 'Only the host can start the game' }, { status: 403 });
    }
    if (game.status !== 'PENDING') {
        return json({ error: 'Game is not in lobby' }, { status: 400 });
    }

    activateGame(game);
    await saveGame(game, platform);
    void notifySessionWorker(platform, gameId, { type: 'gameStarted', gameState: game });

    return json({ ok: true, game });
};
