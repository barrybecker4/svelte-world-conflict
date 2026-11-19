import type { RequestHandler } from './$types';
import { handleLeaveGame, type LeaveGameBody } from '#lib/server/routes/leaveHandler.js';
import { handleGameIdPostRoute } from '#lib/server/routes/gameRouteShell.js';

export const POST: RequestHandler = handleGameIdPostRoute('quitting game', async ({ gameId, platform, request }) => {
    const body = (await request.json()) as LeaveGameBody;
    return handleLeaveGame(body, gameId, platform);
});
