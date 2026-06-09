import { handleJoinGame, type JoinGameBody } from '$lib/server/game/joinGame';
import { handleGameIdPostRoute } from '$lib/server/routes/gameRouteShell';

export const POST = handleGameIdPostRoute('joining game', async ({ gameId, platform, request }) => {
    const body = (await request.json()) as JoinGameBody;
    return handleJoinGame(gameId, body, platform);
});
