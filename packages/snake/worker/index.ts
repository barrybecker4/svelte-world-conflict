import { SnakeRoom } from '#lib/server/room/SnakeRoom.js';
import type { SnakeRoomEnv } from './env';

export { SnakeRoom };

export default {
    async fetch(request: Request, env: SnakeRoomEnv): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === '/websocket') {
            const gameId = url.searchParams.get('gameId');
            if (!gameId) {
                return new Response('Missing gameId', { status: 400 });
            }
            const id = env.SNAKE_ROOM.idFromName(gameId);
            const stub = env.SNAKE_ROOM.get(id);
            return stub.fetch(request);
        }

        const gameId =
            url.searchParams.get('gameId') ??
            (
                (await request
                    .clone()
                    .json()
                    .catch(() => ({}))) as { gameId?: string }
            ).gameId;

        if (!gameId) {
            return new Response('Missing gameId', { status: 400 });
        }

        const id = env.SNAKE_ROOM.idFromName(gameId);
        const stub = env.SNAKE_ROOM.get(id);
        return stub.fetch(request);
    }
};
