/**
 * Separate Worker for GameRoom Durable Object
 */

import { GameRoom } from '$lib/server/game/room/GameRoom';

export { GameRoom };

export default {
    async fetch(request: Request, env: { GAME_ROOM: DurableObjectNamespace }): Promise<Response> {
        const url = new URL(request.url);
        const gameId = url.searchParams.get('gameId');
        if (!gameId) {
            return new Response(JSON.stringify({ error: 'gameId query parameter required' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const path = url.pathname;
        if (
            path.endsWith('/start') ||
            path.endsWith('/stop') ||
            path.endsWith('/tick') ||
            path.endsWith('/state') ||
            path.endsWith('/notify')
        ) {
            const id = env.GAME_ROOM.idFromName(gameId);
            const stub = env.GAME_ROOM.get(id);
            return stub.fetch(request);
        }

        return new Response('GameRoom Durable Object Worker', { status: 200 });
    }
};
