import { WarfrontRoom } from '#lib/server/room/WarfrontRoom.js';
import type { WarfrontRoomEnv } from './env';

export { WarfrontRoom };

export default {
    async fetch(request: Request, env: WarfrontRoomEnv): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === '/websocket') {
            const gameId = url.searchParams.get('gameId');
            if (!gameId) {
                return new Response('Missing gameId', { status: 400 });
            }
            const id = env.WARFRONT_ROOM.idFromName(gameId);
            const stub = env.WARFRONT_ROOM.get(id);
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

        const id = env.WARFRONT_ROOM.idFromName(gameId);
        const stub = env.WARFRONT_ROOM.get(id);
        return stub.fetch(request);
    }
};
