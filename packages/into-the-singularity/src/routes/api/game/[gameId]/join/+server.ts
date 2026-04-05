import type { RequestHandler } from './$types';
import { handleJoinGame } from '$lib/server/routes/joinHandler';
import type { PlayerSetup } from '$lib/game/types';
import { handleGameIdPostRoute } from '$lib/server/routes/gameRouteShell';

type JoinRequestBody = {
    playerName: string;
    playerSetup: PlayerSetup;
    slotIndex?: number;
};

export const POST: RequestHandler = handleGameIdPostRoute('joining game', async ({ gameId, platform, request }) => {
    const body = (await request.json()) as JoinRequestBody;
    return await handleJoinGame(body, gameId, platform);
});
