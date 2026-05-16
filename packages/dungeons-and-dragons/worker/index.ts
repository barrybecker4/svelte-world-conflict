import { DndSessionDO } from './DndSessionDO';
import type { DndWorkerEnv } from './env';

export { DndSessionDO };

export default {
    async fetch(request: Request, env: DndWorkerEnv): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === '/websocket') {
            const gameId = url.searchParams.get('gameId');
            if (!gameId) {
                return new Response('Missing gameId', { status: 400 });
            }
            const id = env.DND_SESSION.idFromName(gameId);
            const stub = env.DND_SESSION.get(id);
            return stub.fetch(request);
        }

        if (url.pathname === '/notify' || url.pathname === '/resume') {
            const gameId =
                url.searchParams.get('gameId') ??
                ((await request.clone().json().catch(() => ({}))) as { gameId?: string }).gameId;
            if (!gameId) {
                return new Response('Missing gameId', { status: 400 });
            }
            const id = env.DND_SESSION.idFromName(gameId);
            const stub = env.DND_SESSION.get(id);
            return stub.fetch(request);
        }

        return new Response('dungeons-and-dragons-session worker', { status: 200 });
    }
};
