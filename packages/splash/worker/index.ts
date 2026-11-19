import { SplashRoom } from '#lib/server/room/SplashRoom.js';
import type { SplashRoomEnv } from './env';

export { SplashRoom };

export default {
    async fetch(request: Request, env: SplashRoomEnv): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === '/websocket') {
            const gameId = url.searchParams.get('gameId');
            if (!gameId) {
                return new Response('Missing gameId', { status: 400 });
            }
            const id = env.SPLASH_ROOM.idFromName(gameId);
            const stub = env.SPLASH_ROOM.get(id);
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

        const id = env.SPLASH_ROOM.idFromName(gameId);
        const stub = env.SPLASH_ROOM.get(id);
        return stub.fetch(request);
    }
};
