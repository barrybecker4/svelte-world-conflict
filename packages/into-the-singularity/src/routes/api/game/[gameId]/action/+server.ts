import type { RequestHandler } from './$types';
import { handleActionPost } from '$lib/server/routes/actionPostHandler';
import { handleGameIdPostRoute } from '$lib/server/routes/gameRouteShell';

export const POST: RequestHandler = handleGameIdPostRoute('executing action', async ({ gameId, platform, request }) => {
    const body = (await request.json()) as { action: string; playerId: string; data: unknown };
    return handleActionPost({ gameId, body, platform });
});
