import { handleLeaveGame, type LeaveGameBody } from '#lib/server/game/leaveGame.js';
import { handleGameIdPostRoute } from '#lib/server/routes/gameRouteShell.js';

export const POST = handleGameIdPostRoute('leaving game', async ({ gameId, platform, request }) => {
    return handleLeaveGame(gameId, (await request.json()) as LeaveGameBody, platform);
});
