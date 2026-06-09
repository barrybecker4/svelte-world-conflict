import { handleResumeGame } from '$lib/server/game/resumeGame';
import { handleGameIdPostRoute } from '$lib/server/routes/gameRouteShell';

export const POST = handleGameIdPostRoute('resuming game', async ({ gameId, platform }) => {
    return handleResumeGame(gameId, platform);
});
