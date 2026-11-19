import { handleResumeGame } from '#lib/server/game/resumeGame.js';
import { handleGameIdPostRoute } from '#lib/server/routes/gameRouteShell.js';

export const POST = handleGameIdPostRoute('resuming game', async ({ gameId, platform }) => {
    return handleResumeGame(gameId, platform);
});
