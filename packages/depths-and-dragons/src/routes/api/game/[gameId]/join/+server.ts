import { handleJoinGame, type JoinGameBody } from '#lib/server/game/joinGame.js';
import { handleGameIdPostRoute } from '#lib/server/routes/gameRouteShell.js';

export const POST = handleGameIdPostRoute('joining game', async ({ gameId, platform, request, locals }) => {
    const body = (await request.json()) as JoinGameBody;
    const eligibleHostId = locals.user?.emailVerifiedAt && locals.isEntitled ? locals.user.id : undefined;
    return handleJoinGame(gameId, body, platform, eligibleHostId);
});
