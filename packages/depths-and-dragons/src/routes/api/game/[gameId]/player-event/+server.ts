import { handlePlayerSlotEventRoute, type PlayerEventBody } from '#lib/server/players/playerSlotEventRoute.js';
import { handleGameIdPostRoute } from '#lib/server/routes/gameRouteShell.js';

export const POST = handleGameIdPostRoute('player event', async ({ gameId, platform, request }) => {
    const body = (await request.json()) as PlayerEventBody;
    return handlePlayerSlotEventRoute(gameId, body, platform);
});
