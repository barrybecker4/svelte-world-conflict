import { handleStartGame, type StartGameBody } from '$lib/server/game/startGame';
import { handleGameIdPostRoute } from '$lib/server/routes/gameRouteShell';

export const POST = handleGameIdPostRoute('starting game', async ({ gameId, platform, request }) => {
    const body = (await request.json()) as StartGameBody;
    return handleStartGame(gameId, body, platform);
});
