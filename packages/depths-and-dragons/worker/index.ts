import { DndSessionDO } from './DndSessionDO';
import { deleteGameArtifacts } from './deleteGameArtifacts';
import type { DndWorkerEnv } from './env';

export { DndSessionDO };

export default {
    async fetch(request: Request, env: DndWorkerEnv): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname.startsWith('/scene-images/') && request.method === 'GET') {
            return serveSceneImage(request, env);
        }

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
            if (!verifyServiceAuth(request, env)) {
                return new Response('Unauthorized', { status: 401 });
            }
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

        const internalGameMatch = url.pathname.match(/^\/internal\/game\/([^/]+)$/);
        if (internalGameMatch && request.method === 'DELETE') {
            if (!verifyServiceAuth(request, env)) {
                return new Response('Unauthorized', { status: 401 });
            }
            const gameId = decodeURIComponent(internalGameMatch[1]!);
            const result = await deleteGameArtifacts(env, gameId);
            return new Response(JSON.stringify({ ok: true, ...result }), {
                headers: { 'Content-Type': 'application/json' }
            });
        }

        return new Response('depths-and-dragons-session worker', { status: 200 });
    }
};

async function serveSceneImage(request: Request, env: DndWorkerEnv): Promise<Response> {
    if (!env.SCENE_IMAGES) {
        return new Response('Scene images not configured', { status: 503 });
    }
    const url = new URL(request.url);
    const suffix = url.pathname.slice('/scene-images/'.length);
    if (!suffix || suffix.includes('..')) {
        return new Response('Invalid path', { status: 400 });
    }
    const key = `images/${suffix}`;
    const object = await env.SCENE_IMAGES.get(key);
    if (!object) {
        return new Response('Not found', { status: 404 });
    }
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set('Cache-Control', 'public, max-age=86400');
    if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'image/jpeg');
    }
    return new Response(object.body, { headers });
}

function isLocalWorkerDev(env: DndWorkerEnv): boolean {
    const url = env.PAGES_APP_URL ?? env.SESSION_PUBLIC_URL ?? '';
    return url.includes('127.0.0.1') || url.includes('localhost');
}

function verifyServiceAuth(request: Request, env: DndWorkerEnv): boolean {
    const secret = env.SERVICE_AUTH_SECRET;
    if (!secret) return isLocalWorkerDev(env);
    return request.headers.get('X-Service-Auth') === secret;
}
