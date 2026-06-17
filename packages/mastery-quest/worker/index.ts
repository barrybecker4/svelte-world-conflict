import type { MqWorkerEnv } from './env';
import { MasteryQuestSessionDO } from './MasteryQuestSessionDO';
import { generateSubSkills } from './subSkillGeneration';

export { MasteryQuestSessionDO };

export default {
    async fetch(request: Request, env: MqWorkerEnv): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === '/websocket') {
            const gameId = url.searchParams.get('gameId');
            if (!gameId) {
                return new Response('gameId required', { status: 400 });
            }
            const id = env.MQ_SESSION.idFromName(gameId);
            const stub = env.MQ_SESSION.get(id);
            return stub.fetch(request);
        }

        if (url.pathname === '/notify' && request.method === 'POST') {
            const clone = request.clone();
            const body = (await clone.json()) as { gameId: string };
            const gameId = body.gameId;
            if (!gameId) return new Response('gameId required', { status: 400 });
            const id = env.MQ_SESSION.idFromName(gameId);
            const stub = env.MQ_SESSION.get(id);
            return stub.fetch(request);
        }

        if (url.pathname === '/generate-sub-skills' && request.method === 'POST') {
            return generateSubSkills(request, env);
        }

        if (url.pathname.startsWith('/concept-images/')) {
            return serveConceptImage(url, env);
        }

        return new Response('Not found', { status: 404 });
    }
};

async function serveConceptImage(url: URL, env: MqWorkerEnv): Promise<Response> {
    if (!env.CONCEPT_IMAGES) return new Response('Not found', { status: 404 });
    const key = url.pathname.replace('/concept-images/', 'images/');
    const obj = await env.CONCEPT_IMAGES.get(key);
    if (!obj) return new Response('Not found', { status: 404 });
    return new Response(obj.body, {
        headers: {
            'Content-Type': 'image/jpeg',
            'Cache-Control': 'public, max-age=86400'
        }
    });
}
