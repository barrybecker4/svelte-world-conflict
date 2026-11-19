import type { RequestHandler } from './$types';
import { handleJoinGame } from '#lib/server/routes/joinHandler.js';
import type { PlayerSetup } from '#lib/game/types.js';
import { handleGameIdPostRoute } from '#lib/server/routes/gameRouteShell.js';

type JoinRequestBody = {
    playerName: string;
    playerSetup: PlayerSetup;
    slotIndex?: number;
};

export const POST: RequestHandler = handleGameIdPostRoute('joining game', async ({ gameId, platform, request }) => {
    const body = (await request.json()) as JoinRequestBody;
    return await handleJoinGame(body, gameId, platform);
});
