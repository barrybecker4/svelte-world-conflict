import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { buildPostGameRecapPayload } from '#lib/server/routes/postGameRecapPayload.js';
import { handleGameIdRoute } from '#lib/server/routes/gameRouteShell.js';

export const GET: RequestHandler = handleGameIdRoute('getting post-game recap', async ({ gameId, platform }) => {
    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game) {
        return json({ error: 'Game not found' }, { status: 404 });
    }
    if (!game.gameState) {
        return json({ error: 'Game state not initialized' }, { status: 500 });
    }
    if (game.status !== 'COMPLETED') {
        return json({ error: 'Recap is only available for completed games' }, { status: 409 });
    }
    return json(buildPostGameRecapPayload(game));
});
