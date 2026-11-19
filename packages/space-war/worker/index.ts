import { SpaceWarRoom } from '#lib/server/room/SpaceWarRoom.js';
import type { SpaceWarRoomEnv } from './env';

export { SpaceWarRoom };

export default {
    async fetch(request: Request, env: SpaceWarRoomEnv): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === '/websocket') {
            const gameId = url.searchParams.get('gameId');
            if (!gameId) {
                return new Response('Missing gameId', { status: 400 });
            }
            const id = env.SPACE_WAR_ROOM.idFromName(gameId);
            const stub = env.SPACE_WAR_ROOM.get(id);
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

        const id = env.SPACE_WAR_ROOM.idFromName(gameId);
        const stub = env.SPACE_WAR_ROOM.get(id);
        return stub.fetch(request);
    }
};
