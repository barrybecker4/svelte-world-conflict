import { WebHockeyRoom } from '#lib/server/room/WebHockeyRoom.js';
import type { WebHockeyRoomEnv } from './env';

export { WebHockeyRoom };

export default {
    async fetch(request: Request, env: WebHockeyRoomEnv): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === '/websocket') {
            const gameId = url.searchParams.get('gameId');
            if (!gameId) {
                return new Response('Missing gameId', { status: 400 });
            }
            const id = env.WEB_HOCKEY_ROOM.idFromName(gameId);
            const stub = env.WEB_HOCKEY_ROOM.get(id);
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

        const id = env.WEB_HOCKEY_ROOM.idFromName(gameId);
        const stub = env.WEB_HOCKEY_ROOM.get(id);
        return stub.fetch(request);
    }
};
