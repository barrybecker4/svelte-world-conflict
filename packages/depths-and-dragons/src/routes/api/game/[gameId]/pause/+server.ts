import { handlePauseGame, type PauseGameBody } from '#lib/server/game/pauseGame.js';
import { handleGameIdPostRoute } from '#lib/server/routes/gameRouteShell.js';

export const POST = handleGameIdPostRoute('pausing game', async ({ gameId, platform, request }) => {
    const body = (await request.json()) as PauseGameBody;
    return handlePauseGame(gameId, body, platform);
});
